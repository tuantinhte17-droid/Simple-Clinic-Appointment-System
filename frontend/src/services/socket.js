import { io } from 'socket.io-client';

/**
 * URL Socket.IO:
 * - VITE_SOCKET_URL nếu được cấu hình
 * - nếu VITE_API_URL là URL tuyệt đối -> dùng origin của nó (cùng server Flask)
 * - còn lại: cùng origin với trang (dev đi qua proxy /socket.io của Vite)
 */
export const getSocketUrl = () => {
  const explicit = import.meta.env.VITE_SOCKET_URL;
  if (explicit) return explicit;
  const apiUrl = import.meta.env.VITE_API_URL;
  if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
    try {
      return new URL(apiUrl).origin;
    } catch {
      /* ignore */
    }
  }
  return undefined; // io(undefined) -> window.location
};

/**
 * Backend (sockets.py) bắt buộc gửi JWT trong `auth.token`,
 * sau đó tự join room "user:<id>" để chỉ nhận event của chính mình.
 */
export const createSocket = () => {
  const token = sessionStorage.getItem('token');
  if (!token) return null;
  return io(getSocketUrl(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 10
  });
};
