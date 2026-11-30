import os
import sys
import tempfile
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from app import create_app
from urllib.parse import urlparse
from app.database import init_db, seed_db, execute_db


def _is_dedicated_test_db(db_url):
    """Chỉ reset dữ liệu khi chắc chắn là DB test (tránh xoá nhầm DB dev/production)."""
    if os.environ.get('TEST_DATABASE_URL'):
        return True
    db_name = urlparse(db_url or '').path.lstrip('/')
    return 'test' in db_name.lower()


@pytest.fixture
def app():
    test_db_url = os.environ.get('TEST_DATABASE_URL') or os.environ.get('DATABASE_URL')

    app = create_app({
        'TESTING': True,
        'DATABASE_URL': test_db_url,
        'JWT_SECRET_KEY': 'test-secret-key-for-pytest-super-secure-32-chars-long'
    })

    with app.app_context():
        init_db()
        if _is_dedicated_test_db(test_db_url):
            # Reset để mỗi test chạy trên dữ liệu seed sạch (test lặp lại không bị 409)
            execute_db(
                "TRUNCATE payment_transactions, appointments, doctors, users, specialties "
                "RESTART IDENTITY CASCADE"
            )
        seed_db()

    yield app

@pytest.fixture
def client(app):
    return app.test_client()

@pytest.fixture
def runner(app):
    return app.test_cli_runner()

def login_as(client, email, password):
    res = client.post('/api/login', json={'email': email, 'password': password})
    assert res.status_code == 200
    data = res.get_json()
    return data['token']

@pytest.fixture
def patient_token(client):
    return login_as(client, 'patient.hung@gmail.com', 'Patient@123')

@pytest.fixture
def patient2_token(client):
    return login_as(client, 'patient.lan@gmail.com', 'Patient@123')

@pytest.fixture
def doctor_token(client):
    return login_as(client, 'doctor.an@clinic.com', 'Doctor@123')

@pytest.fixture
def doctor2_token(client):
    return login_as(client, 'doctor.mai@clinic.com', 'Doctor@123')

@pytest.fixture
def admin_token(client):
    return login_as(client, 'admin@clinic.com', 'Admin@123')
