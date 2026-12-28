import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    port: process.env.WEB_PORT ? Number(process.env.WEB_PORT) : undefined,
    strictPort: true,
  },
})
