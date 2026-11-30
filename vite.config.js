import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  publicDir: 'static',
  build: { assetsInlineLimit: 0 },
  optimizeDeps: { include: ['fzstd', 'onnx-asr-web'] },
  worker: { format: 'es' },
});
