import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';

const repo = fileURLToPath(new URL('..', import.meta.url));
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repo, '');
  return {
    plugins: [react()],
    server: {
      proxy: { '/api': { target: `http://127.0.0.1:${env.PORT || 3000}` } },
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      coverage: { reporter: ['text', 'lcov'] },
    },
  };
});
