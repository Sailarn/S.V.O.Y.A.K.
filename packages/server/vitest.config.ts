import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // No test touches the real data directory (~/.svoyak): each file starts in a fresh one.
    setupFiles: ['./src/testing/dataDir.ts', './src/testing/limitsOff.ts'],
  },
});
