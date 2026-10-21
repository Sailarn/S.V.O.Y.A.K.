import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const SERVER_ORIGIN = process.env.SVOYAK_SERVER ?? 'http://127.0.0.1:7777';

// The owner's admin (D-165): its own build, served by the server at /admin, so no player
// downloads it.
export default defineConfig({
  base: '/admin/',
  plugins: [react(), tailwindcss()],
  // One reader, the charts library most of the app: nothing to gain from splitting it. Maps
  // for Sentry (D-168), uploaded and dropped by the deploy.
  build: { chunkSizeWarningLimit: 1500, sourcemap: 'hidden' },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5175,
    proxy: { '/api': { target: SERVER_ORIGIN, changeOrigin: true } },
  },
});
