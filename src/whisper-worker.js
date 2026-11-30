import { env, pipeline } from '@huggingface/transformers';

// Keep the default usable on ordinary static hosting without cross-origin isolation.
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;

let transcriber;

self.addEventListener('message', async ({ data: { repository, device, samples } }) => {
  try {
    const warm = Boolean(transcriber);
    const loadStarted = performance.now();
    if (!transcriber) {
      self.postMessage({ type: 'stage', stage: 'loading' });
      transcriber = await pipeline('automatic-speech-recognition', repository, {
        device,
        dtype: 'q8',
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
    self.postMessage({ type: 'error', message: error?.message ?? String(error) });
  }
});
