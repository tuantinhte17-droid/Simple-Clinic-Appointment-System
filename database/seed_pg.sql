-- Clinic Appointment System - Seed Data for PostgreSQL
-- Phòng khám chuyên khoa nhỏ: 4 chuyên khoa, mỗi khoa 2 bác sĩ.

-- 1. Chuyên khoa (Specialties)
INSERT INTO specialties (id, name, description) VALUES
(1, 'Răng Hàm Mặt', 'Khám và điều trị nha khoa tổng quát: trám răng, lấy cao răng, điều trị tuỷ, nhổ răng khôn, chỉnh nha và phục hình răng.'),
(2, 'Da liễu', 'Khám, chẩn đoán và điều trị bệnh lý về da, tóc, móng: mụn trứng cá, viêm da, nấm da, nám và chăm sóc da chuyên sâu.'),
(3, 'Tai Mũi Họng', 'Nội soi chẩn đoán và điều trị các bệnh lý tai mũi họng: viêm xoang, viêm họng, viêm amidan, viêm tai giữa cho người lớn và trẻ nhỏ.'),
(4, 'Mắt', 'Đo khúc xạ, khám và điều trị cận thị, loạn thị, khô mắt, viêm kết mạc và các bệnh lý về mắt.')
ON CONFLICT (id) DO NOTHING;

-- 2. Tài khoản người dùng (Users)
-- Mật khẩu mặc định:
-- Admin: Admin@123
-- Doctor: Doctor@123
-- Patient: Patient@123
INSERT INTO users (id, full_name, email, password_hash, role) VALUES
(1, 'Quản Trị Viên Hệ Thống', 'admin@clinic.com', 'scrypt:32768:8:1$rhqvpBR6MSmi9Qnk$e7bab0e4a43a5c96d7aade309ca8441b8dee5fac3254032b85053c7bc9040d24da4b09330c3629ef86fe8708386decf0c28964c5b9074a209296b061e636f383', 'ADMIN'),
(2, 'BS. CKII Nguyễn Văn An', 'doctor.an@clinic.com', 'scrypt:32768:8:1$O9mGmNRDAm5h38JR$15040a08309d245d63e1fdeb238b665501929351d742e11e21bebdc58289e90bc51c6a9006b768dffd3e41930eca712ec936d2d5ad223af0edd4e3ff4418c677', 'DOCTOR'),
(3, 'ThS.BS Đặng Thị Mai', 'doctor.mai@clinic.com', 'scrypt:32768:8:1$O9mGmNRDAm5h38JR$15040a08309d245d63e1fdeb238b665501929351d742e11e21bebdc58289e90bc51c6a9006b768dffd3e41930eca712ec936d2d5ad223af0edd4e3ff4418c677', 'DOCTOR'),
(4, 'ThS.BS Lê Minh Cường', 'doctor.cuong@clinic.com', 'scrypt:32768:8:1$O9mGmNRDAm5h38JR$15040a08309d245d63e1fdeb238b665501929351d742e11e21bebdc58289e90bc51c6a9006b768dffd3e41930eca712ec936d2d5ad223af0edd4e3ff4418c677', 'DOCTOR'),
(5, 'PGS.TS Phạm Thu Hà', 'doctor.ha@clinic.com', 'scrypt:32768:8:1$O9mGmNRDAm5h38JR$15040a08309d245d63e1fdeb238b665501929351d742e11e21bebdc58289e90bc51c6a9006b768dffd3e41930eca712ec936d2d5ad223af0edd4e3ff4418c677', 'DOCTOR'),
(6, 'BS. CKI Hoàng Văn Đức', 'doctor.duc@clinic.com', 'scrypt:32768:8:1$O9mGmNRDAm5h38JR$15040a08309d245d63e1fdeb238b665501929351d742e11e21bebdc58289e90bc51c6a9006b768dffd3e41930eca712ec936d2d5ad223af0edd4e3ff4418c677', 'DOCTOR'),
(7, 'BS. CKI Vũ Thị Lan', 'doctor.lan@clinic.com', 'scrypt:32768:8:1$O9mGmNRDAm5h38JR$15040a08309d245d63e1fdeb238b665501929351d742e11e21bebdc58289e90bc51c6a9006b768dffd3e41930eca712ec936d2d5ad223af0edd4e3ff4418c677', 'DOCTOR'),
(8, 'Nguyễn Văn Hùng', 'patient.hung@gmail.com', 'scrypt:32768:8:1$0DCdd5v8TXysAGGu$d2f90179d6f4517d3f57e917219d6308e3a583ca42a57ae691e060af6e885a0363731911697f0d06bc3d71e57f78255220f1c8286921ce323a2c10351eab833d', 'PATIENT'),
(9, 'Trần Thị Lan', 'patient.lan@gmail.com', 'scrypt:32768:8:1$0DCdd5v8TXysAGGu$d2f90179d6f4517d3f57e917219d6308e3a583ca42a57ae691e060af6e885a0363731911697f0d06bc3d71e57f78255220f1c8286921ce323a2c10351eab833d', 'PATIENT'),
(10, 'BS. CKI Trần Quốc Bảo', 'doctor.bao@clinic.com', 'scrypt:32768:8:1$O9mGmNRDAm5h38JR$15040a08309d245d63e1fdeb238b665501929351d742e11e21bebdc58289e90bc51c6a9006b768dffd3e41930eca712ec936d2d5ad223af0edd4e3ff4418c677', 'DOCTOR'),
(11, 'ThS.BS Ngô Thanh Hương', 'doctor.huong@clinic.com', 'scrypt:32768:8:1$O9mGmNRDAm5h38JR$15040a08309d245d63e1fdeb238b665501929351d742e11e21bebdc58289e90bc51c6a9006b768dffd3e41930eca712ec936d2d5ad223af0edd4e3ff4418c677', 'DOCTOR')
ON CONFLICT (id) DO NOTHING;

-- 3. Hồ sơ Bác sĩ (Doctors) - Mỗi chuyên khoa 2 bác sĩ
INSERT INTO doctors (id, user_id, specialty_id, phone, experience, description, available) VALUES
(1, 2, 1, '0901234567', 12, 'Chuyên sâu điều trị tuỷ, phục hình răng sứ và cấy ghép implant; tư vấn kế hoạch chăm sóc răng miệng lâu dài.', 1),
(2, 3, 1, '0907654321', 7, 'Chỉnh nha mắc cài và khay trong suốt, nha khoa trẻ em; nhẹ nhàng, giúp bệnh nhân bớt lo lắng khi khám răng.', 1),
(3, 4, 2, '0912345678', 10, 'Chuyên sâu điều trị mụn trứng cá chuẩn y khoa, phục hồi màng bảo vệ da và ứng dụng công nghệ thẩm mỹ da hiện đại.', 1),
(4, 5, 2, '0934567890', 15, 'Điều trị viêm da cơ địa, vảy nến, nấm da và các bệnh da mạn tính; tư vấn chăm sóc da cho da nhạy cảm.', 1),
(5, 6, 3, '0945678901', 9, 'Nội soi kỹ thuật cao không đau, điều trị dứt điểm viêm xoang, viêm họng mãn tính, viêm amidan và các bệnh lý thanh quản.', 1),
(6, 7, 4, '0956789012', 11, 'Khám đo khúc xạ chuyên sâu, kiểm soát cận thị học đường, điều trị nhược thị và các bệnh lý giác mạc bảo vệ thị lực.', 1),
(7, 10, 3, '0967890123', 6, 'Khám và điều trị viêm tai giữa, ù tai, nghe kém; nội soi tai mũi họng cho trẻ em và người lớn.', 1),
(8, 11, 4, '0978901234', 8, 'Điều trị khô mắt, viêm kết mạc, viêm bờ mi; tư vấn chăm sóc mắt cho người làm việc nhiều với máy tính.', 1)
ON CONFLICT (id) DO NOTHING;

-- 4. Lịch hẹn khám (Appointments)
INSERT INTO appointments (id, patient_id, doctor_id, date, time, reason, status) VALUES
(1, 8, 1, '2026-12-03', '09:00', 'Đau răng hàm dưới bên phải, ê buốt khi uống nước lạnh', 'CONFIRMED'),
(2, 9, 3, '2026-12-11', '10:00', 'Mụn viêm vùng má kéo dài, muốn tư vấn phác đồ điều trị', 'PENDING'),
(3, 8, 6, '2026-12-14', '14:30', 'Mắt mờ khi nhìn xa, muốn đo lại độ cận', 'PENDING')
ON CONFLICT (id) DO NOTHING;

-- Đồng bộ Sequence tự tăng để không bị xung đột khóa chính khi tạo mới
SELECT setval(pg_get_serial_sequence('users', 'id'), COALESCE(MAX(id), 1)) FROM users;
SELECT setval(pg_get_serial_sequence('specialties', 'id'), COALESCE(MAX(id), 1)) FROM specialties;
SELECT setval(pg_get_serial_sequence('doctors', 'id'), COALESCE(MAX(id), 1)) FROM doctors;
SELECT setval(pg_get_serial_sequence('appointments', 'id'), COALESCE(MAX(id), 1)) FROM appointments;
