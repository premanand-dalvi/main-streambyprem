import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    proxy: {
      '/api/auth': { target: 'http://localhost:8081', changeOrigin: true },
      '/api/payments': { target: 'http://localhost:8081', changeOrigin: true },
      '/api/videos': { target: 'http://localhost:8082', changeOrigin: true }
    }
  }
})
