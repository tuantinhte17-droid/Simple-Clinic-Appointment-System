-- Clinic Appointment System - Database Schema for PostgreSQL
-- 1. Bảng USERS (Tài khoản người dùng: PATIENT, DOCTOR, ADMIN)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL CHECK(role IN ('PATIENT', 'DOCTOR', 'ADMIN')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Bảng SPECIALTIES (Chuyên khoa y tế)
CREATE TABLE IF NOT EXISTS specialties (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT
);

-- 3. Bảng DOCTORS (Hồ sơ Bác sĩ, liên kết 1-1 với Users, N-1 với Specialties)
CREATE TABLE IF NOT EXISTS doctors (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    specialty_id INTEGER NOT NULL REFERENCES specialties(id) ON DELETE RESTRICT,
    phone TEXT,
    experience INTEGER DEFAULT 0,
    description TEXT,
    available INTEGER DEFAULT 1 CHECK(available IN (0, 1))
);

-- 4. Bảng APPOINTMENTS (Lịch hẹn khám bệnh)
CREATE TABLE IF NOT EXISTS appointments (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    reason TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
    diagnosis TEXT,
    prescription TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Bảng PAYMENT_TRANSACTIONS (Giao dịch đặt cọc nhận qua webhook SePay)
-- UNIQUE(sepay_transaction_id): tầng 2 chống xử lý trùng webhook.
-- ON DELETE RESTRICT: không xoá được lịch hẹn đã có tiền đặt cọc.
CREATE TABLE IF NOT EXISTS payment_transactions (
    id SERIAL PRIMARY KEY,
    appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE RESTRICT,
    sepay_transaction_id VARCHAR(100) NOT NULL UNIQUE,
    amount INTEGER NOT NULL,
    transfer_type VARCHAR(10) NOT NULL DEFAULT 'in',
    content TEXT,
    gateway VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_doctors_specialty ON doctors(specialty_id);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments(patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON appointments(doctor_id);
CREATE INDEX IF NOT EXISTS idx_appointments_slot ON appointments(doctor_id, date, time);

-- Migration cho DB cũ: payment_transactions từng dùng ON DELETE CASCADE -> đổi sang RESTRICT
-- (giữ lịch sử thanh toán, không cho xoá lịch hẹn đã đặt cọc). Chạy lại nhiều lần vẫn an toàn.
ALTER TABLE payment_transactions
    DROP CONSTRAINT IF EXISTS payment_transactions_appointment_id_fkey;
ALTER TABLE payment_transactions
    ADD CONSTRAINT payment_transactions_appointment_id_fkey
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE RESTRICT;
