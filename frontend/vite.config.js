import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const BACKEND = 'http://localhost:5005';

export default defineConfig({
  plugins: [react()],
  server: {
    // 5173 khớp với CORS_ORIGINS mặc định của backend
    port: 5173,
    proxy: {
      '/api': {
        target: BACKEND,
        changeOrigin: true,
        secure: false
      },
      // Socket.IO (realtime: lịch mới, cập nhật trạng thái, thanh toán đặt cọc)
      '/socket.io': {
        target: BACKEND,
        changeOrigin: true,
        ws: true
      }
    }
  }
});
