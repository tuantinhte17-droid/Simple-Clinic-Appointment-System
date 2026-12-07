import uuid
import time
from contextlib import contextmanager
from .extensions import redis_client

RELEASE_LOCK_LUA = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"""

class RedisLock:
    def __init__(self, key: str, timeout: int = 15):
        """
        :param key: Key định danh tài nguyên cần khóa (VD: lock:slot:doc1:2026-10-15:08:00)
        :param timeout: Thời gian tự giải phóng lock (giây) đề phòng server bị crash đột ngột (TTL)
        """

        self.key = key
        self.timeout = timeout
        self.token = str(uuid.uuid4())

    def acquire(self) -> bool:
        """
        Cố gắng chiếm lock nguyên tử bằng SET key value NX EX timeout
        nx=True: Chỉ set nếu key CHƯA tồn tại
        ex=timeout: Hết hạn sau `timeout` giây
        """
        try:
            return bool(redis_client.set(self.key, self.token, nx =True, ex=self.timeout))

        except Exception as e:
          print(f"[Redis Lock Error] {e}")
          return False

    def release(self):
        """Giải phóng lock qua Lua Script"""
        try:
            redis_client.eval(RELEASE_LOCK_LUA,1, self.key, self.token)
        except Exception as e:
            print(f"[Redis Release Error] {e}")

@contextmanager
def acquire_lock(key: str, timeout: int = 15):
    """
    Context manager để dùng với cú pháp 'with'
    """
    lock = RedisLock(key, timeout)
    acquired = lock.acquire()
    try: 
        yield acquired
    finally:
        if acquired:
            lock.release()




          


        



    
