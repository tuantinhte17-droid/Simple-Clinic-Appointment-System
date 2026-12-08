import os
import re
import hmac
import hashlib
import urllib.parse
from flask import Blueprint, request, jsonify, Request
from .models import Appointment
from .routes import notify_doctor
from .auth import token_required
from .extensions import socket_io, redis_client, user_room
from .database import execute_db, get_db

payment_bp = Blueprint("payment", __name__)
DEPOSIT_AMOUNT = 50000
IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60
CLINIC_CONTENT_REGEX = re.compile(r'CLINIC\s*(\d+)')


@payment_bp.get('/payment/sepay/qr/<int:appointment_id>')
@token_required
def create_sepay_qr(current_user, appointment_id):
    appt = Appointment.find_by_id(appointment_id)
    if not appt:
        return jsonify({"error": {"code": "not_found", "message": "Lịch hẹn không tồn tại", "details": {}}}), 404
    if appt['patient_id'] != current_user['user_id']:
        return jsonify({"error": {"code": "forbidden", "message": "Bạn không có quyền truy cập lịch này", "details": {}}}), 403
    if appt['status'] != 'PENDING':
        return jsonify({"error": {"code": "invalid_state", "message": "Chỉ lịch hẹn đang chờ xác nhận mới cần đặt cọc", "details": {}}}), 422

    bank_brand = os.getenv("SEPAY_BANK_BRAND", "MBBank")
    account_no = os.getenv("SEPAY_ACCOUNT_NO") or os.getenv("SEPAY_ACCOUNT_ID", "")
    account_name = os.getenv("SEPAY_ACCOUNT_NAME", "")

    transfer_content = f"CLINIC {appointment_id}"
    qr_url = "https://qr.sepay.vn/img?" + urllib.parse.urlencode({
        "bank": bank_brand,
        "acc": account_no,
        "template": "compact",
        "amount": DEPOSIT_AMOUNT,
        "des": transfer_content,
    })

    return jsonify({
        "success": True,
        "appointment_id": appointment_id,
        "amount": DEPOSIT_AMOUNT,
        "bank_brand": bank_brand,
        "account_no": account_no,
        "account_name": account_name,
        "transfer_content": transfer_content,
        "qr_image_url": qr_url
    }), 200


def _idempotency_key(transaction_id: str) -> str:
    return f"idempotency:sepay:{transaction_id}"


def redis_fast_gate(transaction_id: str, ttl_seconds: int = IDEMPOTENCY_TTL_SECONDS) -> bool:
    """Tầng 1: chặn nhanh request trùng. Redis lỗi -> cho qua, DB sẽ chặn ở tầng 2."""
    try:
        return bool(redis_client.set(_idempotency_key(transaction_id), "PROCESSING", nx=True, ex=ttl_seconds))
    except Exception as e:
        print(f"[Redis Gate Warning - Bypass to DB]: {e}")
        return True


def release_redis_gate(transaction_id: str):
    """Gỡ key khi xử lý thất bại để SePay retry vẫn được xử lý lại (không mất giao dịch)."""
    try:
        redis_client.delete(_idempotency_key(transaction_id))
    except Exception as e:
        print(f"[Redis Gate Release Warning]: {e}")


def save_payment_record(appointment_id: int, transaction_id: str, amount: int, content: str, gateway: str) -> bool:
    """
    Tầng 2: UNIQUE(sepay_transaction_id) trong DB.
    INSERT ... ON CONFLICT DO NOTHING là nguyên tử -> không có race giữa check và insert.
    Trả về True nếu đây là lần ghi đầu tiên, False nếu đã tồn tại.
    """
    insert_sql = """
        INSERT INTO payment_transactions (appointment_id, sepay_transaction_id, amount, transfer_type, content, gateway)
        VALUES (%s, %s, %s, 'in', %s, %s)
        ON CONFLICT (sepay_transaction_id) DO NOTHING
        RETURNING id
    """
    last_id, _ = execute_db(insert_sql, (appointment_id, str(transaction_id), amount, content, gateway), commit=False)
    return last_id is not None


def verify_sepay_webhook(req: Request) -> bool:
    expected_api_key = os.getenv("SEPAY_API_KEY") or os.getenv("SEPAY_API_TOKEN")
    webhook_secret = os.getenv("SEPAY_WEBHOOK_SECRET")

    # Cách 1: header "Authorization: Apikey <key>"
    parts = req.headers.get("Authorization", "").split()
    if expected_api_key and len(parts) == 2 and hmac.compare_digest(parts[1], expected_api_key):
        return True

    # Cách 2: chữ ký HMAC-SHA512 trên raw body
    x_signature = req.headers.get("X-Signature") or req.headers.get("X-Sepay-Signature")
    if webhook_secret and x_signature:
        computed = hmac.new(webhook_secret.encode('utf-8'), req.get_data(), hashlib.sha512).hexdigest()
        if hmac.compare_digest(computed.lower(), x_signature.strip().lower()):
            return True

    # Không có cấu hình nào khớp -> từ chối
    return False


@payment_bp.post("/payment/sepay/webhook")
def sepay_webhook():
    """
    Route public để SePay server gọi sang khi phát sinh giao dịch nhận tiền.
    Payload SePay gửi mẫu:
    {
      "id": 123456,
      "gateway": "MBBank",
      "transactionDate": "2026-11-27 21:30:00",
      "accountNumber": "0123456789",
      "transferType": "in",
      "transferAmount": 50000,
      "accumulated": 1050000,
      "code": null,
      "content": "CLINIC 12 chuyen tien",
      "referenceCode": "FT26..."
    }
    """
    if not verify_sepay_webhook(request):
        return jsonify({"success": False, "message": "Unauthorized webhook signature"}), 401

    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"success": False, "message": "Invalid JSON"}), 400

    transaction_id = str(data.get("id") or "").strip()
    transfer_type = str(data.get("transferType") or "").lower()
    content = str(data.get("content") or "").upper()
    gateway = str(data.get("gateway") or "Bank")
    try:
        amount_in = int(data.get("transferAmount") or 0)
    except (TypeError, ValueError):
        return jsonify({"success": False, "message": "Invalid transferAmount"}), 400

    if not transaction_id:
        return jsonify({"success": False, "message": "Missing transaction id"}), 400

    # Các giao dịch không liên quan: trả 200 để SePay không retry vô ích
    if transfer_type != "in":
        return jsonify({"success": True, "message": "Ignored outgoing transfer"}), 200
    match = CLINIC_CONTENT_REGEX.search(content)
    if not match:
        return jsonify({"success": True, "message": "Not a clinic deposit transaction"}), 200
    if amount_in < DEPOSIT_AMOUNT:
        return jsonify({"success": True, "message": "Amount is less than required deposit, ignored"}), 200

    appointment_id = int(match.group(1))

    # Tầng 1: Redis fast gate
    if not redis_fast_gate(transaction_id):
        return jsonify({
            "success": True,
            "message": f"[Layer 1 - Redis] Transaction {transaction_id} already processed."
        }), 200

    try:
        appt = Appointment.find_by_id(appointment_id)
        if not appt:
            release_redis_gate(transaction_id)
            return jsonify({"success": True, "message": f"Appointment {appointment_id} not found, ignored"}), 200

        # Tầng 2: Database UNIQUE (cùng transaction với update status)
        recorded = save_payment_record(
            appointment_id=appointment_id,
            transaction_id=transaction_id,
            amount=amount_in,
            content=content,
            gateway=gateway
        )
        if not recorded:
            return jsonify({
                "success": True,
                "message": f"[Layer 2 - Database] Transaction {transaction_id} already recorded in DB."
            }), 200

        # Chỉ xác nhận lịch đang PENDING (không "hồi sinh" lịch đã huỷ / đã khám)
        _, updated = execute_db(
            "UPDATE appointments SET status = 'CONFIRMED' WHERE id = %s AND status = 'PENDING'",
            (appointment_id,),
            commit=False
        )
        get_db().commit()  # ghi payment + đổi status trong CÙNG 1 transaction
    except Exception as e:
        release_redis_gate(transaction_id)
        print(f"[Webhook Error] {transaction_id}: {e}")
        return jsonify({"success": False, "message": "Internal error, please retry"}), 500

    if updated:
        event = {
            'appointment_id': appointment_id,
            'amount': amount_in,
            'status': 'CONFIRMED',
            'patient_id': appt['patient_id'],
            'doctor_id': appt['doctor_id']
        }
        socket_io.emit('payment_success', event, to=user_room(appt['patient_id']))

        # Báo cho bác sĩ phụ trách để dashboard tự làm mới
        notify_doctor(appt['doctor_id'], 'appointment_changed', {
            'appointment_id': appointment_id,
            'action': 'paid',
            'status': 'CONFIRMED'
        })

    return jsonify({
        "success": True,
        "message": f"Payment {transaction_id} for appointment #{appointment_id} completed successfully."
    }), 200
