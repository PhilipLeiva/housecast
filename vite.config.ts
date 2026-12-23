import path from 'path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// No secrets are injected here: anything placed in the bundle is public.
export default defineConfig(({ mode }) => ({
  // `--mode demo` builds the static demo: relative asset paths (it is served from a subpath) and no server features.
  base: mode === 'demo' ? './' : '/',
  // The demo is public: never inline values from .env files (they hold personal local paths).
  envDir: mode === 'demo' ? false : undefined,
  build: { outDir: mode === 'demo' ? 'dist-demo' : 'dist' },
  define: { 'import.meta.env.VITE_DEMO': JSON.stringify(mode === 'demo' ? 'true' : 'false') },
  server: {
    port: 3000,
    // `npm run dev:server` serves the API on 8080 for local development.
    proxy: { '/api': 'http://localhost:8080' },
    watch: { ignored: ['**/*.png'] },
  },
  // Many tests start ffmpeg or a server: 5 seconds, the default, is too short when the computer is busy.
  test: { testTimeout: 30_000, hookTimeout: 30_000 },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': path.resolve(import.meta.dirname, '.') },
  },
}));
