import concurrent.futures
def test_race_condition_prevention(client, patient_token, patient2_token):
    """
    Bắn đồng thời 2 request đặt trùng 1 slot của Doctor 1.
    Chỉ duy nhất 1 request được 201, request còn lại phải bị 409 (slot_locked hoặc appointment_conflict).
    """
    payload = {'doctor_id': 3,
               'date': "2029-10-27",
               'time': '10:30',
               'reason': "Test concurrency lock"
               }

    tokens = [patient_token, patient2_token]
    results = []

    def make_booking(token):
        return client.post('/api/appointments', json = payload, 
                           headers={'Authorization': f"Bearer {token}"})

    with concurrent.futures.ThreadPoolExecutor(max_workers=2 ) as executor:
        futures = [executor.submit(make_booking,t) for t in tokens]
        for f in concurrent.futures.as_completed(futures):
          results.append(f.result())
    status_codes = [res.status_code for res in results]
    responses = [res.get_json() for res in results]
    print(f"\n[DEBUG] Status codes: {status_codes}")
    print(f"[DEBUG] Responses: {responses}")

    assert 201 in status_codes, f"Phải có đúng 1 request thành công. Thực tế: {status_codes}, Response: {responses}"
    assert 409 in status_codes, f"Request còn lại phải bị chặn 409. Thực tế: {status_codes}, Response: {responses}"
    assert status_codes.count(201) == 1

    

