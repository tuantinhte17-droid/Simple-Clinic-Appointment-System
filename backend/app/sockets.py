from flask_socketio import join_room
from .extensions import socket_io, user_room
from .auth import decode_token


@socket_io.on('connect')
def handle_connect(auth=None):
    """
    Bắt buộc client gửi JWT khi kết nối:
        io(url, { auth: { token } })
    Token hợp lệ -> join vào room riêng "user:<id>".
    Không có / sai token -> từ chối kết nối.
    """
    token = (auth or {}).get('token') if isinstance(auth, dict) else None
    payload = decode_token(token) if token else None
    if not payload or not payload.get('user_id'):
        return False
    join_room(user_room(payload['user_id']))
