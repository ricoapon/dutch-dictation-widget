import { cp, mkdir, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { defineConfig } from 'vite';
import { REDUX_MODEL } from './src/models.js';

const root = import.meta.dirname;
const widgetEntry = resolve(root, 'speech/v1/redux.js');
const modelRepo = REDUX_MODEL.onnx.repo;

function includeWidgetModel() {
  return {
    name: 'include-redux-model',
    apply: 'build',
    async writeBundle({ dir }) {
      const dest = resolve(dir, 'models', modelRepo);
      const source = resolve(root, 'public/models/onnx', modelRepo);
      const files = Object.keys(REDUX_MODEL.onnx.fileBytes);
      const available = await Promise.all(files.map((file) => stat(resolve(source, file), { throwIfNoEntry: false })));
      if (!available.every((entry, index) => entry?.size === REDUX_MODEL.onnx.fileBytes[files[index]])) {
        this.info('Complete local Redux model unavailable. The widget will download it from Hugging Face.');
        return;
      }
      for (const file of files) {
        const target = resolve(dest, file);
        await mkdir(dirname(target), { recursive: true });
        await cp(resolve(source, file), target);
      }
      await cp(resolve(root, 'public/ATTRIBUTION.txt'), resolve(dir, 'ATTRIBUTION.txt'));
    },
  };
}

export default defineConfig(({ mode }) => {
  const widgetOnly = mode === 'widget';
  return {
    base: './',
    publicDir: widgetOnly ? false : 'public',
    plugins: widgetOnly ? [includeWidgetModel()] : [],
    server: { watch: { ignored: ['**/dist-widget/**'] } },
    build: {
      assetsInlineLimit: 0,
      outDir: widgetOnly ? 'dist-widget' : 'dist',
      rolldownOptions: {
        input: widgetOnly ? { redux: widgetEntry } : {
          lab: resolve(root, 'index.html'),
          dictation: resolve(root, 'dictation.html'),
          redux: widgetEntry,
        },
        output: {
          entryFileNames: (chunk) => chunk.name === 'redux'
            ? (widgetOnly ? 'redux.js' : 'speech/v1/redux.js')
            : 'assets/[name]-[hash].js',
        },
      },
    },
    optimizeDeps: { include: ['@huggingface/transformers', 'fzstd', 'onnx-asr-web', 'vosk-browser'] },
    worker: { format: 'es' },
  };
});
