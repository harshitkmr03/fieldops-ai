import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  envDir: './',
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:7070',
        changeOrigin: true,
        secure: false,
        configure(proxy) {
          proxy.on('error', (_error, _request, response) => {
            if (response.headersSent) return
            response.writeHead(503, { 'Content-Type': 'application/json' })
            response.end(
              JSON.stringify({
                error: 'SERVICE_UNAVAILABLE',
                message: 'The FieldOps API is not running. Start the backend service and try again.',
              })
            )
          })
        },
      },
    },
  },
})
