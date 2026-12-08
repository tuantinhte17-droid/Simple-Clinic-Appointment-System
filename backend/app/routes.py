from datetime import datetime, timezone, timedelta
from flask import Blueprint, request, jsonify
from psycopg2 import errors as pg_errors
from .models import User, Specialty, Doctor, Appointment
from .auth import hash_password, verify_password, generate_token, token_required, role_required
from .validation import (
    validate_register,
    validate_login,
    validate_appointment,
    validate_appointment_update,
    validate_status_update,
    validate_doctor_create
)
from .extensions import socket_io, user_room
from .lock import acquire_lock
from .database import query_db

api_bp = Blueprint('api', __name__)
VN_TZ = timezone(timedelta(hours=7))

# Bảng chuyển trạng thái hợp lệ cho Bác sĩ
ALLOWED_TRANSITIONS = {
    'PENDING': {'CONFIRMED', 'CANCELLED'},
    'CONFIRMED': {'COMPLETED'},   # đã xác nhận thì bác sĩ không được huỷ
    'COMPLETED': set(),
    'CANCELLED': set(),
}

def notify_doctor(doctor_id, event, payload):
    """Gửi socket event tới room riêng của bác sĩ (doctor_id là doctors.id)."""
    doctor = Doctor.find_by_id(doctor_id)
    if doctor:
        socket_io.emit(event, payload, to=user_room(doctor['user_id']))

def parse_appt_datetime(date_str, time_str):
    try:
        return datetime.strptime(f"{date_str} {time_str}", '%Y-%m-%d %H:%M').replace(tzinfo=VN_TZ)
    except (TypeError, ValueError):
        return None

def status_changed_response():
    return error_response(
        "status_changed",
        "Trạng thái lịch hẹn vừa được thay đổi bởi thao tác khác. Vui lòng tải lại.",
        status_code=409
    )

def error_response(code, message, details=None, status_code=400):
    return jsonify({
        "error": {
            "code": code,
            "message": message,
            "details": details or {}
        }
    }), status_code

# Health check
@api_bp.get('/health')
def health():
    return jsonify({"status": "ok", "service": "Clinic Appointment System"}), 200

# 1. Register (Patient) - POST /api/register
@api_bp.post('/register')
def register():
    data = request.get_json(silent=True)
    if data is None:
        return error_response("bad_request", "Malformed request body or invalid JSON.", status_code=400)

    errors = validate_register(data)
    if errors:
        return error_response("validation_failed", "The request body is invalid.", errors, status_code=422)

    email = data['email'].strip().lower()
    existing = User.find_by_email(email)
    if existing:
        return error_response("email_exists", "This email address is already registered.", status_code=409)

    pwd_hash = hash_password(data['password'])
    user_id = User.create(
        full_name=data['full_name'].strip(),
        email=email,
        password_hash=pwd_hash,
        role='PATIENT'
    )

    created_user = User.find_by_id(user_id)
    return jsonify({
        "message": "User registered successfully.",
        "user": created_user
    }), 201

# 2. Login (Patient / Doctor / Admin) - POST /api/login
@api_bp.post('/login')
def login():
    data = request.get_json(silent=True)
    if data is None:
        return error_response("bad_request", "Malformed request body or invalid JSON.", status_code=400)

    errors = validate_login(data)
    if errors:
        return error_response("validation_failed", "The request body is invalid.", errors, status_code=422)

    email = data['email'].strip().lower()
    user = User.find_by_email(email)
    if not user or not verify_password(user['password_hash'], data['password']):
        return error_response("invalid_credentials", "Invalid email or password.", status_code=401)

    token = generate_token(user_id=user['id'], role=user['role'])
    return jsonify({
        "token": token,
        "user": {
            "id": user['id'],
            "full_name": user['full_name'],
            "email": user['email'],
            "role": user['role']
        }
    }), 200

# 3. View Doctor List (Patient / Public) - GET /api/doctors
@api_bp.get('/doctors')
def get_doctors():
    doctors = Doctor.get_all()
    return jsonify(doctors), 200

# 4. View Doctor Detail (Patient / Public) - GET /api/doctors/<int:doctor_id>
@api_bp.get('/doctors/<int:doctor_id>')
def get_doctor(doctor_id):
    doctor = Doctor.find_by_id(doctor_id)
    if not doctor:
        return error_response("not_found", "Doctor not found.", status_code=404)
    return jsonify(doctor), 200

# 5. Book Appointment (Patient) - POST /api/appointments
@api_bp.post('/appointments')
@token_required
@role_required('PATIENT')
def book_appointment(current_user):
    data = request.get_json(silent=True)
    if data is None:
        return error_response("bad_request", "Malformed request body or invalid JSON.", status_code=400)

    errors = validate_appointment(data)
    if errors:
        return error_response("validation_failed", "The request body is invalid.", errors, status_code=422)

    doctor_id = int(data['doctor_id'])
    doctor = Doctor.find_by_id(doctor_id)
    if not doctor:
        return error_response("not_found", "Doctor not found.", status_code=404)
    if not doctor.get('available'):
        return error_response("doctor_unavailable", "This doctor is not accepting appointments.", status_code=422)

    date = data['date'].strip()
    time = data['time'].strip()
    reason = (data.get('reason') or '').strip()

    lock_key = f"lock:doctor:{doctor_id}:{date}:{time}"
    with acquire_lock(lock_key, timeout=15) as acquired:
        if not acquired:
            return error_response(
                code="slot_blocked",
                message="Khung giờ này đang có người thao tác hoặc đặt lịch. Vui lòng thử lại sau.",
                details={},
                status_code=409
            )

        # Slot already booked?
        if Appointment.check_conflict(doctor_id, date, time):
            return error_response(
                code="appointment_conflict",
                message="This doctor is already booked at this time.",
                details={},
                status_code=409
            )

        try:
            appt_id = Appointment.create(
                patient_id=current_user['user_id'],
                doctor_id=doctor_id,
                date=date,
                time=time,
                reason=reason
            )
        except pg_errors.UniqueViolation:
            # Chốt chặn cuối ở DB (unique index uq_appointments_doctor_slot)
            return error_response("appointment_conflict", "This doctor is already booked at this time.", status_code=409)

    created_appt = Appointment.find_by_id(appt_id)

    # Bắn socket thông báo lịch khám mới CHỈ tới bác sĩ được đặt
    socket_io.emit('new_appt_created', {
        'appointment': created_appt,
        'doctor_id': created_appt['doctor_id']
    }, to=user_room(doctor['user_id']))
    
    return jsonify({
        "message": "Appointment booked successfully.",
        "appointment": created_appt
    }), 201

# 6. View My Appointments (Patient) - GET /api/my-appointments
@api_bp.get('/my-appointments')
@token_required
@role_required('PATIENT')
def get_my_appointments(current_user):
    appointments = Appointment.find_by_patient(current_user['user_id'])
    return jsonify(appointments), 200

# 7. Cancel Appointment (Patient / Owner) - DELETE /api/appointments/<int:appointment_id>
@api_bp.delete('/appointments/<int:appointment_id>')
@token_required
def cancel_appointment(current_user, appointment_id):
    appt = Appointment.find_by_id(appointment_id)
    if not appt:
        return error_response("not_found", "Appointment not found.", status_code=404)

    # Ownership check: Only the patient who booked this appointment can cancel it
    if current_user['role'] != 'PATIENT' or appt['patient_id'] != current_user['user_id']:
        return error_response("forbidden", "You can only cancel your own appointments.", status_code=403)

    if appt['status'] != 'PENDING':
        return error_response(
            "validation_failed",
            f"Không thể huỷ lịch hẹn đang ở trạng thái '{appt['status']}'.",
            {"status": f"Appointment is already {appt['status']}."},
            status_code=422
        )

    # Huỷ mềm: giữ bản ghi + lịch sử thanh toán (không DELETE)
    if not Appointment.cancel(appointment_id):
       return status_changed_response()

    notify_doctor(appt['doctor_id'], 'appointment_changed', {
        'appointment_id': appointment_id,
        'action': 'cancelled',
        'status': 'CANCELLED'
    })
    return "", 204

@api_bp.patch('/appointments/<int:appointment_id>')
@token_required
@role_required('PATIENT')
def edit_appointment(current_user, appointment_id):
    appt = Appointment.find_by_id(appointment_id)
    if not appt:
        return error_response("not_found", "Appointment not found.", status_code=404)

    if appt['patient_id'] != current_user['user_id']:
        return error_response("forbidden", "You can only edit your own appointments.", status_code=403)

    if appt['status'] != 'PENDING':
        return error_response(
            "validation_failed",
            "Chỉ có thể sửa lịch hẹn đang ở trạng thái 'Chờ xác nhận' (PENDING).",
            {"status": "Only PENDING appointments can be edited."},
            status_code=422
        )

    data = request.get_json(silent=True)
    if data is None:
        return error_response("bad_request", "Malformed request body or invalid JSON.", status_code=400)

    errors = validate_appointment_update(data)
    if errors:
        return error_response("validation_failed", "The request body is invalid.", errors, status_code=422)

    new_doctor_id = int(data['doctor_id']) if data.get('doctor_id') is not None else appt['doctor_id']
    new_date = (data.get('date') or appt['date']).strip()
    new_time = (data.get('time') or appt['time']).strip()
    new_reason = (data['reason'] if data.get('reason') is not None else (appt['reason'] or '')).strip()

    if new_doctor_id != appt['doctor_id']:
        new_doctor = Doctor.find_by_id(new_doctor_id)
        if not new_doctor:
            return error_response("not_found", "Doctor not found.", status_code=404)
        if not new_doctor.get('available'):
            return error_response("doctor_unavailable", "This doctor is not accepting appointments.", status_code=422)

    appt_dt = parse_appt_datetime(new_date, new_time)
    if appt_dt is None:
        return error_response("validation_failed", "Invalid date/time.", {"datetime": "Invalid date or time."}, status_code=422)
    if appt_dt <= datetime.now(VN_TZ):
        return error_response(
            "validation_failed",
            "Không thể đặt lịch hẹn vào thời điểm đã qua. Vui lòng chọn ngày và giờ trong tương lai.",
            {"datetime": "Appointment datetime must be in the future."},
            status_code=422
        )

    conflict_sql = """
        SELECT id FROM appointments
        WHERE doctor_id = ? AND date = ? AND time = ? AND status != 'CANCELLED' AND id != ?
    """
    lock_key = f"lock:doctor:{new_doctor_id}:{new_date}:{new_time}"
    with acquire_lock(lock_key, timeout=15) as acquired:
        if not acquired:
            return error_response(
                "slot_blocked",
                "Khung giờ này đang có người thao tác hoặc đặt lịch. Vui lòng thử lại sau.",
                status_code=409
            )
        if query_db(conflict_sql, (new_doctor_id, new_date, new_time, appointment_id), one=True):
            return error_response("appointment_conflict", "This doctor is already booked at this time.", status_code=409)
        try:
            updated = Appointment.update(appointment_id, new_doctor_id, new_date, new_time, new_reason)
        except pg_errors.UniqueViolation:
            return error_response("appointment_conflict", "This doctor is already booked at this time.", status_code=409)
        if not updated:
            return status_changed_response()

    updated_appt = Appointment.find_by_id(appointment_id)

    if new_doctor_id != appt['doctor_id']:
        # Bác sĩ cũ: lịch đã được chuyển đi; bác sĩ mới: như một lịch mới được đặt
        notify_doctor(appt['doctor_id'], 'appointment_changed', {
            'appointment_id': appointment_id,
            'action': 'reassigned'
        })
        notify_doctor(new_doctor_id, 'new_appt_created', {
            'appointment': updated_appt,
            'doctor_id': new_doctor_id
        })
    else:
        notify_doctor(new_doctor_id, 'appointment_changed', {
            'appointment_id': appointment_id,
            'action': 'updated'
        })

    return jsonify({
        "message": "Appointment updated successfully.",
        "appointment": updated_appt
    }), 200

# 8. View Appointments (Doctor) - GET /api/doctor/appointments
@api_bp.get('/doctor/appointments')
@token_required
@role_required('DOCTOR')
def get_doctor_appointments(current_user):
    doctor = Doctor.find_by_user_id(current_user['user_id'])
    if not doctor:
        return error_response("not_found", "Doctor profile not found for this user.", status_code=404)

    appointments = Appointment.find_by_doctor(doctor['id'])
    return jsonify(appointments), 200

# 9. Update Appointment Status (Doctor / Owner) - PUT /api/doctor/appointments/<int:appointment_id>
@api_bp.put('/doctor/appointments/<int:appointment_id>')
@token_required
@role_required('DOCTOR')
def update_appointment_status(current_user, appointment_id):
    doctor = Doctor.find_by_user_id(current_user['user_id'])
    if not doctor:
        return error_response("not_found", "Doctor profile not found for this user.", status_code=404)

    appt = Appointment.find_by_id(appointment_id)
    if not appt:
        return error_response("not_found", "Appointment not found.", status_code=404)

    # Ownership check: Doctor must be the assigned doctor for this appointment
    if appt['doctor_id'] != doctor['id']:
        return error_response("forbidden", "You can only update appointments assigned to you.", status_code=403)

    data = request.get_json(silent=True)
    if data is None:
        return error_response("bad_request", "Malformed request body or invalid JSON.", status_code=400)

    errors = validate_status_update(data)
    if errors:
        return error_response("validation_failed", "The request body is invalid.", errors, status_code=422)

    status = data['status'].upper()
    diagnosis = data.get('diagnosis')
    prescription = data.get('prescription')
    current_status = appt['status']

    # Quy tắc nghiệp vụ y tế (xem ALLOWED_TRANSITIONS):
    # - PENDING   -> CONFIRMED | CANCELLED
    # - CONFIRMED -> COMPLETED (chỉ khi đã đến giờ khám); bác sĩ không được huỷ lịch đã xác nhận
    # - COMPLETED / CANCELLED: trạng thái cuối, không đổi được nữa
    if status not in ALLOWED_TRANSITIONS.get(current_status, set()):
        if current_status in ('COMPLETED', 'CANCELLED'):
            message = f"Không thể thay đổi trạng thái của lịch hẹn đã ở trạng thái '{current_status}'."
        elif status == 'COMPLETED':
            message = "Lịch hẹn cần được Bác sĩ xác nhận (CONFIRMED) trước khi đánh dấu hoàn thành khám."
        elif current_status == 'CONFIRMED' and status == 'CANCELLED':
            message = "Lịch hẹn đã được xác nhận, Bác sĩ không thể huỷ."
        else:
            message = f"Không thể chuyển trạng thái từ '{current_status}' sang '{status}'."
        return error_response(
            "validation_failed",
            message,
            {"status": f"Transition {current_status} -> {status} is not allowed."},
            status_code=422
        )

    if status == 'COMPLETED':
        appt_dt = parse_appt_datetime(appt['date'], appt['time'])
        if appt_dt is not None and datetime.now(VN_TZ) < appt_dt:
            return error_response(
                "validation_failed",
                "Chưa đến thời gian hẹn khám. Bác sĩ chỉ có thể đánh dấu hoàn tất khi ca khám đã hoặc đang diễn ra.",
                {"datetime": "Cannot complete appointment before its scheduled date and time."},
                status_code=422
            )

    if not Appointment.update_status(appointment_id, status, current_status, diagnosis, prescription):
         return status_changed_response()
    updated_appt = Appointment.find_by_id(appointment_id)

    socket_io.emit('appointment_updated', {
        'appointment_id': appointment_id,
        'status': status,
        'diagnosis': diagnosis,
        'prescription': prescription,
        'patient_id': appt['patient_id']
    }, to=user_room(appt['patient_id']))   # chỉ gửi cho đúng bệnh nhân
 
    return jsonify({
        "message": "Appointment status updated successfully.",
        "appointment": updated_appt
    }), 200

# 10. Manage Doctors (Admin) - POST & DELETE /api/admin/doctors[/<int:doctor_id>]
@api_bp.post('/admin/doctors')
@token_required
@role_required('ADMIN')
def create_doctor(current_user):
    data = request.get_json(silent=True)
    if data is None:
        return error_response("bad_request", "Malformed request body or invalid JSON.", status_code=400)

    errors = validate_doctor_create(data)
    if errors:
        return error_response("validation_failed", "The request body is invalid.", errors, status_code=422)

    email = data['email'].strip().lower()
    if User.find_by_email(email):
        return error_response("email_exists", "A user with this email address already exists.", status_code=409)

    specialty_id = int(data['specialty_id'])
    specialty = Specialty.find_by_id(specialty_id)
    if not specialty:
        return error_response("not_found", "Specialty not found.", status_code=404)

    pwd_hash = hash_password(data['password'])
    user_id = User.create(
        full_name=data['full_name'].strip(),
        email=email,
        password_hash=pwd_hash,
        role='DOCTOR'
    )

    doctor_id = Doctor.create(
        user_id=user_id,
        specialty_id=specialty_id,
        phone=data.get('phone', '').strip(),
        experience=int(data.get('experience', 0)),
        description=data.get('description', '').strip(),
        available=1
    )

    created_doctor = Doctor.find_by_id(doctor_id)
    return jsonify({
        "message": "Doctor created successfully.",
        "doctor": created_doctor
    }), 201

@api_bp.delete('/admin/doctors/<int:doctor_id>')
@token_required
@role_required('ADMIN')
def delete_doctor(current_user, doctor_id):
    doctor = Doctor.find_by_id(doctor_id)
    if not doctor:
        return error_response("not_found", "Doctor not found.", status_code=404)

    try:
        Doctor.delete(doctor_id)
    except (pg_errors.ForeignKeyViolation, pg_errors.RestrictViolation):
        # ON DELETE RESTRICT ném RestrictViolation, NO ACTION ném ForeignKeyViolation
        return error_response(
            "doctor_has_payments",
            "Bác sĩ có lịch hẹn đã thanh toán, không thể xoá. Hãy chuyển sang trạng thái ngừng nhận lịch.",
            status_code=409
        )
    return "", 204

@api_bp.get('/admin/patients')
@token_required
@role_required('ADMIN')
def get_all_patients(current_user):
    patients = User.get_all_patients()
    return jsonify(patients), 200

@api_bp.get('/admin/appointments')
@token_required
@role_required('ADMIN')
def get_all_appointments(current_user):
    appointments = Appointment.get_all()
    return jsonify(appointments), 200

# Helper: Get all specialties
@api_bp.get('/specialties')
def get_specialties():
    specialties = Specialty.get_all()
    return jsonify(specialties), 200
