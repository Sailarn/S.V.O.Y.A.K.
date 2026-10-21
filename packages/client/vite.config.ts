import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const SERVER_ORIGIN = process.env.SVOYAK_SERVER ?? 'http://127.0.0.1:7777';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Maps for Sentry (D-168): the deploy uploads them and drops them, so no page links to them.
  build: { sourcemap: 'hidden' },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    // Phones on the same network open this address, so dev is never localhost-only.
    host: true,
    proxy: {
      '/api': { target: SERVER_ORIGIN, changeOrigin: true },
      '/ws': { target: SERVER_ORIGIN, ws: true },
    },
  },
});
