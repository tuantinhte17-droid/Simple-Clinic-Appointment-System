import os
import time
import random
import concurrent.futures
from app.extensions import redis_client
from app.models import Appointment

def get_unique_slot():
    """Sinh ngày giờ trong tương lai ngẫu nhiên để không bao giờ bị trùng slot 409"""
    random_day = random.randint(10, 28)
    random_month = random.randint(1, 12)
    random_hour = random.randint(8, 16)
    random_minute = random.choice(["00", "30"])
    # Năm 2028 trong tương lai
    date_str = f"2028-{random_month:02d}-{random_day:02d}"
    time_str = f"{random_hour:02d}:{random_minute}"
    return date_str, time_str

# Thêm 'app' vào danh sách tham số: (app, client, patient_token, monkeypatch)
def test_payment_idempotency_two_layers(app, client, patient_token, monkeypatch):
    """
    Test toàn diện cơ chế Idempotency 2 tầng (Redis + Database)
    """
    test_api_key = "TEST_SEPAY_API_KEY_123"
    monkeypatch.setenv("SEPAY_API_KEY", test_api_key)
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Apikey {test_api_key}"
    }

    # 1. Tạo slot ngẫu nhiên tránh lỗi 409
    date_str, time_str = get_unique_slot()
    res_book = client.post('/api/appointments', json={
        'doctor_id': 1,
        'date': date_str,
        'time': time_str,
        'reason': 'Kham test thanh toan SePay'
    }, headers={'Authorization': f'Bearer {patient_token}'})
    
    assert res_book.status_code == 201, f"Lỗi tạo lịch: {res_book.get_json()}"
    appt_id = res_book.get_json()['appointment']['id']

    tx_id = f"TEST_TX_{appt_id}_{int(time.time() * 1000)}"
    webhook_payload = {
        "id": tx_id,
        "transferType": "in",
        "transferAmount": 50000,
        "content": f"CLINIC {appt_id} dat coc",
        "gateway": "MBBank"
    }

    redis_client.delete(f"idempotency:sepay:{tx_id}")

    # -------------------------------------------------------------------------
    # KỊCH BẢN 1: Bắn Webhook lần 1 (Giao dịch mới) -> Xử lý thành công
    # -------------------------------------------------------------------------
    res1 = client.post('/api/payment/sepay/webhook', json=webhook_payload, headers=headers)
    assert res1.status_code == 200, f"Webhook fail: {res1.get_json()}"
    data1 = res1.get_json()
    assert data1["success"] is True
    assert "completed successfully" in data1["message"]

    # SỬA TẠI ĐÂY: Bọc trong with app.app_context() để truy vấn DB hợp lệ
    with app.app_context():
        appt_after = Appointment.find_by_id(appt_id)
        assert appt_after['status'] == 'CONFIRMED'

    # -------------------------------------------------------------------------
    # KỊCH BẢN 2: Bắn Webhook lần 2 (Giả lập SePay retry ngay sau đó)
    # Kỳ vọng: TẦNG 1 (Redis Fast Gate) chặn đứng ngay lập tức!
    # -------------------------------------------------------------------------
    res2 = client.post('/api/payment/sepay/webhook', json=webhook_payload, headers=headers)
    assert res2.status_code == 200
    data2 = res2.get_json()
    assert data2["success"] is True
    assert "[Layer 1 - Redis]" in data2["message"], "Request lần 2 phải bị Tầng 1 (Redis) chặn"

    # -------------------------------------------------------------------------
    # KỊCH BẢN 3: Giả lập Redis bị restart / xoá cache (Cache Miss)
    # Kỳ vọng: TẦNG 2 (Database Unique Constraint) phát hiện và chặn đứng!
    # -------------------------------------------------------------------------
    redis_client.delete(f"idempotency:sepay:{tx_id}")  # Xóa key trên Redis

    res3 = client.post('/api/payment/sepay/webhook', json=webhook_payload, headers=headers)
    assert res3.status_code == 200
    data3 = res3.get_json()
    assert data3["success"] is True
    assert "[Layer 2 - Database]" in data3["message"], "Request lần 3 khi mất Redis phải bị Tầng 2 (DB) chặn"


def test_concurrent_webhook_retries(client, patient_token, monkeypatch):
    """
    KỊCH BẢN 4: Bắn đồng thời 5 request webhook cùng lúc
    Chỉ duy nhất 1 request lọt vào ghi DB, 4 request còn lại bị chặn.
    """
    test_api_key = "TEST_CONCURRENT_API_KEY"
    monkeypatch.setenv("SEPAY_API_KEY", test_api_key)
    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Apikey {test_api_key}"
    }

    # Tạo slot ngẫu nhiên
    date_str, time_str = get_unique_slot()
    res_book = client.post('/api/appointments', json={
        'doctor_id': 1,
        'date': date_str,
        'time': time_str,
        'reason': 'Kham test concurrent webhook'
    }, headers={'Authorization': f'Bearer {patient_token}'})
    
    assert res_book.status_code == 201, f"Lỗi tạo lịch: {res_book.get_json()}"
    appt_id = res_book.get_json()['appointment']['id']

    tx_id = f"CONCURRENT_TX_{appt_id}_{int(time.time() * 1000)}"
    webhook_payload = {
        "id": tx_id,
        "transferType": "in",
        "transferAmount": 50000,
        "content": f"CLINIC {appt_id}",
        "gateway": "VCB"
    }
    redis_client.delete(f"idempotency:sepay:{tx_id}")

    results = []
    def fire_webhook():
        return client.post('/api/payment/sepay/webhook', json=webhook_payload, headers=headers)

    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as executor:
        futures = [executor.submit(fire_webhook) for _ in range(5)]
        for f in concurrent.futures.as_completed(futures):
            results.append(f.result())

    status_codes = [r.status_code for r in results]
    assert all(code == 200 for code in status_codes)

    messages = [r.get_json()["message"] for r in results]
    success_count = sum(1 for m in messages if "completed successfully" in m)
    blocked_count = sum(1 for m in messages if "[Layer 1 - Redis]" in m or "[Layer 2 - Database]" in m)

    assert success_count == 1, f"Chỉ được phép có đúng 1 request ghi nhận thành công, nhưng có {success_count}"
    assert blocked_count == 4, f"4 request còn lại bắt buộc phải bị Idempotency chặn, nhưng chỉ có {blocked_count}"