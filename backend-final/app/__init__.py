import os
from flask import Flask, jsonify
from .extensions import socket_io
from flask_cors import CORS
from dotenv import load_dotenv
from .database import close_db, init_db, seed_db, get_db_url
from .routes import api_bp
from .payment import payment_bp
from . import sockets  # noqa: F401  (đăng ký socket event handlers)

load_dotenv()

def create_app(test_config=None):
    app = Flask(__name__)

    # Default configuration (KHÔNG có secret mặc định: thiếu env thì app dừng ngay)
    app.config.from_mapping(
        SECRET_KEY=os.environ.get('SECRET_KEY'),
        JWT_SECRET_KEY=os.environ.get('JWT_SECRET_KEY'),
        DATABASE_URL=os.environ.get('DATABASE_URL'),
        REDIS_URL=os.environ.get('REDIS_URL', 'redis://localhost:6379/0'),
    )

    if test_config:
        app.config.update(test_config)

    if not app.config.get('DATABASE_URL'):
        raise RuntimeError("DATABASE_URL is required (PostgreSQL connection string)")
    if not app.config.get('JWT_SECRET_KEY'):
        raise RuntimeError("JWT_SECRET_KEY is required")
    if not app.config.get('SECRET_KEY'):
        app.config['SECRET_KEY'] = app.config['JWT_SECRET_KEY']

    # CORS: giới hạn theo env CORS_ORIGINS (phân tách bằng dấu phẩy)
    cors_origins = [o.strip() for o in os.environ.get(
        'CORS_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173'
    ).split(',') if o.strip()]
    app.config['CORS_ORIGINS'] = cors_origins
    CORS(app, resources={r"/api/*": {"origins": cors_origins}})

    app.register_blueprint(payment_bp, url_prefix='/api')

    # Register Blueprint with prefix /api
    app.register_blueprint(api_bp, url_prefix='/api')

    # Close DB connection at teardown
    app.teardown_appcontext(close_db)

    # Standard JSON error handlers
    @app.errorhandler(400)
    def handle_bad_request(e):
        return jsonify({
            "error": {
                "code": "bad_request",
                "message": getattr(e, 'description', 'Bad request.'),
                "details": {}
            }
        }), 400

    @app.errorhandler(404)
    def handle_not_found(e):
        return jsonify({
            "error": {
                "code": "not_found",
                "message": getattr(e, 'description', 'Resource not found.'),
                "details": {}
            }
        }), 404

    @app.errorhandler(405)
    def handle_method_not_allowed(e):
        return jsonify({
            "error": {
                "code": "method_not_allowed",
                "message": "HTTP method not allowed for this endpoint.",
                "details": {}
            }
        }), 405

    @app.errorhandler(500)
    def handle_internal_server_error(e):
        return jsonify({
            "error": {
                "code": "internal_server_error",
                "message": "An internal server error occurred.",
                "details": {}
            }
        }), 500

    # Auto-initialize DB check (PostgreSQL)
    # Schema and initial data can be seeded using `python seed.py`


    socket_io.init_app(app, cors_allowed_origins=cors_origins)

    return app
