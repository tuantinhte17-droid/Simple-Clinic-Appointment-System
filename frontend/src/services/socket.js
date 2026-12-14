import { io } from 'socket.io-client';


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


export const createSocket = () => {
  const token = sessionStorage.getItem('token');
  if (!token) return null;
  return io(getSocketUrl(), {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 10
  });
};
