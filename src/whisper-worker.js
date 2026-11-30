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

function describeFailure(error, stage) {
  const detail = String(error?.message ?? error);
  if (/bad_alloc|out of memory|failed to allocate memory/i.test(detail)) {
    return `WebAssembly could not allocate enough memory while ${stage}. Try a smaller model.`;
  }
  const runtimeCode = detail.match(/^\d+$|model execution: "(\d+)"/i);
  if (runtimeCode) return `WebAssembly returned runtime code ${runtimeCode[1] ?? runtimeCode[0]} while ${stage}.`;
  if (stage === 'loading the model' && error instanceof TypeError && /fetch|network/i.test(detail)) {
    return 'Could not fetch the model files. Check that your browser can reach Hugging Face and try again.';
  }
  return detail;
}

self.addEventListener('message', async ({ data: { repository, dtype = 'q8', samples } }) => {
  let stage = 'loading the model';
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

    stage = 'transcribing';
    self.postMessage({ type: 'stage', stage });
    const started = performance.now();
    const result = await transcriber(samples, { language: 'dutch', task: 'transcribe' });
    self.postMessage({
      type: 'result', text: result.text.trim(), loadMs, warm, transcriptionMs: performance.now() - started,
    });
  } catch (error) {
    self.postMessage({ type: 'error', message: describeFailure(error, stage) });
  }
});
