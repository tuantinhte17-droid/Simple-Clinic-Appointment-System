import os
from dotenv import load_dotenv
from app import create_app
from app.extensions import socket_io

load_dotenv()
app = create_app()
if __name__ == '__main__':
    host = os.environ.get("HOST", '0.0.0.0')
    port = int(os.environ.get('PORT', 5005))
    debug = os.environ.get('FLASK_DEBUG', 'False').lower() == 'true'
    print("==================================================")
    print(" Clinic Appointment System - Flask Server")
    print(f" Server running at: http://localhost:{port}")
    print(f" API Health check: http://localhost:{port}/api/health")
    print("==================================================")
    # run.py chỉ dùng cho local dev; production chạy qua gunicorn.
    # Flask-SocketIO chặn server Werkzeug khi debug=False nếu không bật cờ này.
    socket_io.run(app, host=host, port=port, debug=debug, use_reloader=False,
                  allow_unsafe_werkzeug=True)

