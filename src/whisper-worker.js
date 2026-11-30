import { env, pipeline } from '@huggingface/transformers';

env.allowLocalModels = false;
// Keep the default usable on ordinary static hosting without cross-origin isolation.
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
// Serve the WASM binary that ships with the installed Transformers.js version.
env.backends.onnx.wasm.wasmPaths = {
  wasm: new URL('../node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.wasm', import.meta.url).href,
};

let transcriber;

self.addEventListener('message', async ({ data: { repository, dtype = 'q8', samples } }) => {
  try {
    const warm = Boolean(transcriber);
    const loadStarted = performance.now();
    if (!transcriber) {
      self.postMessage({ type: 'stage', stage: 'loading' });
      transcriber = await pipeline('automatic-speech-recognition', repository, {
        device: 'wasm',
        dtype,
        progress_callback: ({ status, file, progress }) => {
          if (status === 'progress' && Number.isFinite(progress)) {
            self.postMessage({ type: 'progress', file, progress });
          }
        },
      });
    }
    const loadMs = warm ? 0 : performance.now() - loadStarted;

    self.postMessage({ type: 'stage', stage: 'transcribing' });
    const started = performance.now();
    const result = await transcriber(samples, { language: 'dutch', task: 'transcribe' });
    self.postMessage({
      type: 'result', text: result.text.trim(), loadMs, warm, transcriptionMs: performance.now() - started,
    });
  } catch (error) {
    const message = !transcriber && error instanceof TypeError && /fetch|network/i.test(error.message)
      ? 'Could not fetch the model files. Check that your browser can reach Hugging Face and try again.'
      : (error?.message ?? String(error));
    self.postMessage({ type: 'error', message });
  }
});
