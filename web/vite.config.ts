import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In dev, /api goes to the local backend (ember/backend: pnpm dev).
export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ['three', 'react', 'react-dom', '@react-three/fiber'] },
  server: { host: true, proxy: { '/api': { target: 'http://localhost:8787', rewrite: (p) => p.replace(/^\/api/, '') } } },
  build: { chunkSizeWarningLimit: 4000 },
});
