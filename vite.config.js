import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || './',
  publicDir: 'static',
  build: {
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: {
        demo: resolve(import.meta.dirname, 'index.html'),
        embed: resolve(import.meta.dirname, 'embed.html'),
      },
    },
  },
  optimizeDeps: { include: ['fzstd', 'onnx-asr-web'] },
  worker: { format: 'es' },
});
