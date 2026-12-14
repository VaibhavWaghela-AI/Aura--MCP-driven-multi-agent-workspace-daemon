import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // Proxy API calls directly to the Python orchestrator
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
      // Proxy WebSocket to the Python orchestrator
      '/ws': {
        target: 'ws://localhost:8000',
        ws: true,
      },
      // Keep /stream proxy for legacy SSE streaming
      '/stream': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
})
