import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 0 },
  optimizeDeps: { include: ['@huggingface/transformers', 'fzstd', 'onnx-asr-web', 'vosk-browser'] },
  worker: { format: 'es' },
});
