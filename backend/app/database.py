import os
import datetime
from flask import g, current_app
import psycopg2
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool

# PostgreSQL Connection Pool (Tối ưu hiệu năng & thread-safe cho concurrent requests)
_pool = None

def get_db_url():
    if current_app:
        return current_app.config.get('DATABASE_URL') or os.environ.get('DATABASE_URL')
    return os.environ.get('DATABASE_URL')

def get_pool():
    global _pool
    if _pool is None:
        db_url = get_db_url()
        if not db_url:
            raise RuntimeError("DATABASE_URL is not set. Please provide a valid PostgreSQL connection string.")
        
        # Hỗ trợ URL dạng postgres:// (chuẩn cũ của Heroku/Render) sang postgresql://
        if db_url.startswith('postgres://'):
            db_url = db_url.replace('postgres://', 'postgresql://', 1)
            
        _pool = ThreadedConnectionPool(
            minconn=1,
            maxconn=20,
            dsn=db_url,
            cursor_factory=RealDictCursor
        )
    return _pool

def get_db():
    """Lấy connection từ connection pool cho request hiện tại"""
    if 'db' not in g:
        pool = get_pool()
        g.db = pool.getconn()
    return g.db

def close_db(e=None):
    """Trả connection về pool khi kết thúc request.
    Luôn rollback trước để connection không bị kẹt ở trạng thái
    'idle in transaction' hoặc 'current transaction is aborted'."""
    db = g.pop('db', None)
    if db is not None:
        try:
            db.rollback()
        except Exception:
            pass
        finally:
            try:
                get_pool().putconn(db)
            except Exception:
                pass

def query_db(query, args=(), one=False):
    """
    Thực thi câu lệnh SELECT trên PostgreSQL:
    - Tự động thay thế dấu placeholder '?' sang '%s' nếu có.
    - Format datetime/date sang ISO string để trả về JSON chuẩn xác.
    """
    db = get_db()
    pg_query = query.replace('?', '%s')
    cur = db.cursor()
    try:
        cur.execute(pg_query, args)
        rv = cur.fetchall()
    except Exception:
        db.rollback()
        raise
    finally:
        cur.close()

    results = []
    for r in rv:
        row_dict = {}
        for k, v in dict(r).items():
            if isinstance(v, (datetime.date, datetime.datetime)):
                row_dict[k] = v.isoformat()
            else:
                row_dict[k] = v
        results.append(row_dict)
        
    return (results[0] if results else None) if one else results

def execute_db(query, args=(), commit=True):
    """
    Thực thi câu lệnh INSERT / UPDATE / DELETE trên PostgreSQL:
    - Tự động thay thế '?' sang '%s'.
    - Tự động thêm RETURNING id cho câu lệnh INSERT để lấy id vừa tạo.
    """
    db = get_db()
    pg_query = query.replace('?', '%s')
    is_insert = pg_query.strip().upper().startswith('INSERT')
    
    if is_insert and 'RETURNING' not in pg_query.upper():
        pg_query += ' RETURNING id'

    cur = db.cursor()
    try:
        cur.execute(pg_query, args)

        last_id = None
        if is_insert:
            row = cur.fetchone()
            if row and 'id' in row:
                last_id = row['id']

        row_count = cur.rowcount
        if commit:
            db.commit()
        return last_id, row_count
    except Exception:
        db.rollback()   # xoá trạng thái "transaction is aborted"
        raise           # ném lỗi lại cho nơi gọi xử lý
    finally:
        cur.close()

def init_db():
    """Khởi tạo schema từ file database/schema_pg.sql"""
    db_url = get_db_url()
    if db_url.startswith('postgres://'):
        db_url = db_url.replace('postgres://', 'postgresql://', 1)
        
    conn = psycopg2.connect(db_url)
    schema_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'database', 'schema_pg.sql'))
    with open(schema_path, 'r', encoding='utf-8') as f:
        sql_content = f.read()
    cur = conn.cursor()
    cur.execute(sql_content)
    conn.commit()
    cur.close()
    conn.close()

def seed_db():
    """Nạp dữ liệu mẫu ban đầu từ file database/seed_pg.sql"""
    db_url = get_db_url()
    if db_url.startswith('postgres://'):
        db_url = db_url.replace('postgres://', 'postgresql://', 1)
        
    conn = psycopg2.connect(db_url)
    seed_path = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'database', 'seed_pg.sql'))
    with open(seed_path, 'r', encoding='utf-8') as f:
        sql_content = f.read()
    cur = conn.cursor()
    cur.execute(sql_content)
    conn.commit()
    cur.close()
    conn.close()
