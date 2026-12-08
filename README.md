Clinic Appointment System - Group 9
Hệ thống đặt lịch khám trực tuyến cho **Phòng Khám Đa Khoa - Tình Dũng**, kết nối giữa **Bệnh nhân**, **Bác sĩ** và **Quản trị viên phòng khám**.
---
## 1. Giới thiệu Dự án
Dự án được xây dựng theo kiến trúc tách rời giữa Frontend Single-Page Application và Backend RESTful API:
* **Frontend:** React 18, Vite, React Router v6, Context API, Socket.IO client, CSS tùy biến responsive.
* **Backend:** Python Flask REST API (Application Factory & Blueprint), Flask-SocketIO cho thông báo realtime.
* **Database:** PostgreSQL (khóa ngoại, Check Constraints, Unique Index).
* **Redis:** khóa phân tán chống đặt trùng khung giờ, chống xử lý trùng webhook thanh toán.
* **Bảo mật:** JWT Authentication, phân quyền theo vai trò (RBAC: `PATIENT`, `DOCTOR`, `ADMIN`), mã hóa mật khẩu bằng `scrypt`.
* **Nghiệp vụ nổi bật:**
  * Chống trùng lịch khám (409), chặn đặt lịch quá khứ (UTC+7), quy trình duyệt ca khám.
  * Đặt cọc 50.000đ qua mã QR **SePay**; webhook tự xác nhận lịch hẹn, chống xử lý trùng 2 lớp (Redis + UNIQUE trong DB).
  * Thông báo realtime: bác sĩ nhận thông báo khi có lịch mới / bệnh nhân hủy, sửa, đổi bác sĩ / đặt cọc; bệnh nhân nhận thông báo khi bác sĩ cập nhật trạng thái hoặc khi đặt cọc thành công.

Phòng khám gồm **4 chuyên khoa**, mỗi khoa 2 bác sĩ: Răng Hàm Mặt, Da liễu, Tai Mũi Họng, Mắt.

---
## 2. Danh Sách Tài Khoản Dùng Thử (Demo Accounts)
Các tài khoản có sẵn sau khi nạp dữ liệu mẫu (`database/seed_pg.sql`):
| Vai trò | Email đăng nhập | Mật khẩu | Quyền hạn & Chức năng thao tác |
|---|---|---|---|
| **Bệnh nhân**<br>*(Patient)* | `patient.hung@gmail.com`<br>`patient.lan@gmail.com` | `Patient@123` | • Xem danh sách & chi tiết bác sĩ theo chuyên khoa.<br>• Đặt lịch hẹn khám bệnh theo khung giờ.<br>• Đặt cọc qua mã QR SePay.<br>• Xem, chỉnh sửa thông tin hoặc hủy lịch hẹn của mình. |
| **Bác sĩ**<br>*(Doctor)* | `doctor.an@clinic.com` (Răng Hàm Mặt)<br>`doctor.mai@clinic.com` (Răng Hàm Mặt)<br>`doctor.cuong@clinic.com` (Da liễu)<br>`doctor.ha@clinic.com` (Da liễu)<br>`doctor.duc@clinic.com` (Tai Mũi Họng)<br>`doctor.bao@clinic.com` (Tai Mũi Họng)<br>`doctor.lan@clinic.com` (Mắt)<br>`doctor.huong@clinic.com` (Mắt) | `Doctor@123` | • Xem danh sách bệnh nhân đã đặt lịch với mình.<br>• Xác nhận lịch khám (`CONFIRMED`).<br>• Đánh dấu hoàn thành buổi khám (`COMPLETED`), ghi chẩn đoán & đơn thuốc. |
| **Quản trị viên**<br>*(Admin)* | `admin@clinic.com` | `Admin@123` | • Bảng điều khiển thống kê tổng quan phòng khám.<br>• Thêm mới bác sĩ kèm chuyên khoa hoặc xóa bác sĩ.<br>• Theo dõi toàn bộ lịch hẹn và danh sách bệnh nhân. |

---
## 3. Cấu trúc thư mục
```
backend/    Flask API + Socket.IO (app/, tests/, run.py, seed.py)
database/   schema_pg.sql (cấu trúc bảng), seed_pg.sql (dữ liệu mẫu)
frontend/   React + Vite
```

---
## 4. Chạy dự án ở máy local

### Yêu cầu
* Python 3.11+
* Node.js 18+
* Docker (để chạy PostgreSQL và Redis)

### Bước 1: Chạy PostgreSQL và Redis bằng Docker
```bash
docker run -d --name app_postgres -e POSTGRES_PASSWORD=<mat-khau> -e POSTGRES_DB=clinic_db \
  -p 5432:5432 -v clinic_pg_data:/var/lib/postgresql/data postgres:16
docker run -d --name app_redis -p 6379:6379 redis:7-alpine
```
Nếu đã có container `app_postgres` / `app_redis` thì chỉ cần bật Docker Desktop.

### Bước 2: Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env      # rồi điền DATABASE_URL, JWT_SECRET_KEY, SEPAY_*...
python seed.py            # tạo bảng + nạp dữ liệu mẫu (chỉ cần chạy lần đầu)
python run.py             # http://localhost:5005  (kiểm tra: /api/health)
```

### Bước 3: Frontend
```bash
cd frontend
npm install
npm run dev               # http://localhost:5173
```
Khi chạy local, Vite tự chuyển `/api` và `/socket.io` sang `http://localhost:5005`, không cần cấu hình thêm.
Khi deploy, xem `frontend/.env.example` (`VITE_API_URL`, `VITE_SOCKET_URL`).

### Reset database về dữ liệu mẫu
Lệnh dưới **xóa toàn bộ dữ liệu** của các bảng phòng khám rồi nạp lại. Nên backup trước:
```bash
docker exec app_postgres pg_dump -U postgres -Fc clinic_db > clinic_db_backup.dump

( echo "DROP TABLE IF EXISTS payment_transactions, appointments, doctors, users, specialties CASCADE;"; \
  cat database/schema_pg.sql database/seed_pg.sql ) \
  | docker exec -i app_postgres psql -q -U postgres -d clinic_db -v ON_ERROR_STOP=1 --single-transaction
```

---
## 5. Thanh toán đặt cọc qua SePay

**Luồng:**
1. Bệnh nhân bấm **Đặt cọc 50.000đ** → frontend gọi `GET /api/payment/sepay/qr/<id>` và hiện mã QR (nội dung chuyển khoản `CLINIC <id>`).
2. Bệnh nhân quét QR bằng app ngân hàng.
3. SePay gọi webhook `POST /api/payment/sepay/webhook` → backend lưu giao dịch, chuyển lịch sang `CONFIRMED`.
4. Bệnh nhân và bác sĩ nhận thông báo realtime qua Socket.IO.

**Cấu hình** (trong `backend/.env`): `SEPAY_BANK_BRAND`, `SEPAY_ACCOUNT_NO`, `SEPAY_ACCOUNT_NAME`, và `SEPAY_API_KEY` (hoặc `SEPAY_WEBHOOK_SECRET`).
Trên trang quản lý SePay, đặt URL webhook là `https://<backend>/api/payment/sepay/webhook`.
Khi chạy local, SePay không gọi được `localhost`, cần dùng ngrok (hoặc tương tự) để có URL public.

**Giả lập webhook khi test local** (thay `<ID>` bằng số lịch hẹn; mỗi lần dùng một `"id"` khác, trùng `"id"` sẽ bị bỏ qua):
```bash
curl -X POST localhost:5005/api/payment/sepay/webhook \
  -H "Authorization: Apikey <SEPAY_API_KEY>" -H "Content-Type: application/json" \
  -d '{"id":"test-1","transferType":"in","transferAmount":50000,"content":"CLINIC <ID>"}'
```

---
## 6. Chạy test backend
Test sẽ **xóa và nạp lại dữ liệu** nên phải dùng database riêng có chữ `test` trong tên:
```bash
docker exec app_postgres createdb -U postgres clinic_test_db   # lần đầu

cd backend
TEST_DATABASE_URL=postgresql://postgres:<mat-khau>@localhost:5432/clinic_test_db \
JWT_SECRET_KEY=test DATABASE_URL=postgresql://postgres:<mat-khau>@localhost:5432/clinic_test_db \
.venv/bin/python -m pytest -q
```
Cần Redis đang chạy (đặt lịch dùng khóa Redis).
