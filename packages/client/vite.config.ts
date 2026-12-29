import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { build, defineConfig, type Plugin } from 'vite';
import { type LanguageChoice, languagePreload } from './src/build/languagePreload';
import { FALLBACK_LANGUAGE, LANGUAGES } from './src/i18n/languages';
import { ACCOUNT_KEY } from './src/state/accountKey';

const SERVER_ORIGIN = process.env.SVOYAK_SERVER ?? 'http://127.0.0.1:7777';
const ALIAS = { '@': fileURLToPath(new URL('./src', import.meta.url)) };

const LANGUAGE_CHOICE: LanguageChoice = {
  languages: LANGUAGES,
  fallback: FALLBACK_LANGUAGE,
  accountKey: ACCOUNT_KEY,
};

/** The service worker (D-180) as a bundle of its own beside the app: `sw.js` at the root, so
 *  its scope is the whole app, and sharing no chunk with it, so it loads as a plain script. */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'svoyak-service-worker',
    apply: 'build',
    configResolved: (config) => {
      outDir = config.build.outDir;
    },
    closeBundle: async () => {
      await build({
        configFile: false,
        logLevel: 'warn',
        resolve: { alias: ALIAS },
        build: {
          outDir,
          emptyOutDir: false,
          copyPublicDir: false,
          lib: {
            entry: fileURLToPath(new URL('./src/sw.ts', import.meta.url)),
            formats: ['iife'],
            name: 'svoyakWorker',
            fileName: () => 'sw.js',
          },
        },
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), languagePreload(LANGUAGE_CHOICE), serviceWorker()],
  // Maps for Sentry (D-168): the deploy uploads them and drops them, so no page links to them.
  build: { sourcemap: 'hidden' },
  resolve: { alias: ALIAS },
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
