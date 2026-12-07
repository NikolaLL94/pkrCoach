import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue()],
  // `npm run server` (port 8787) handles the online play websocket while developing
  server: { proxy: { '/ws': { target: 'ws://localhost:8787', ws: true } } },
})
