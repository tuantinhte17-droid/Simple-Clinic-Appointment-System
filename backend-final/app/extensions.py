from flask_socketio import SocketIO
import os
import redis

# cors_allowed_origins được cấu hình trong create_app() theo env CORS_ORIGINS
socket_io = SocketIO(async_mode="threading")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
redis_client = redis.from_url(REDIS_URL, decode_responses=True)


def user_room(user_id) -> str:
    """Room riêng của từng user: chỉ user đó nhận được event của mình."""
    return f"user:{user_id}"
