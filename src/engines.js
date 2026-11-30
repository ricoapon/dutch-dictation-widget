import { SAMPLE_RATE } from './audio.js';
import { voskArchive } from './models.js';

let onnxWorker;
let vosk;

function untilComplete(signal, timeoutMs, timeoutMessage, start) {
  signal.throwIfAborted();
  let dispose;
  return new Promise((resolve, reject) => {
    function abort() { reject(signal.reason); }
    const timeout = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
    signal.addEventListener('abort', abort, { once: true });

    let cleanup;
    dispose = () => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      cleanup?.();
    };
    cleanup = start(resolve, reject);
  }).finally(() => dispose());
}

async function runWorker(model, samples, signal, onUpdate) {
  if (onnxWorker?.id !== model.id) {
    onnxWorker?.worker.terminate();
    const worker = model.onnx
      ? new Worker(new URL('./onnx-worker.js', import.meta.url), { type: 'module' })
      : new Worker(new URL('./whisper-worker.js', import.meta.url), { type: 'module' });
    onnxWorker = { id: model.id, worker };
  }
  const { worker } = onnxWorker;

  try {
    return await untilComplete(signal, 900_000, `${model.name} timed out. Try again or choose a smaller model.`, (resolve, reject) => {
      function message({ data }) {
        if (data.type === 'result') resolve(data);
        else if (data.type === 'error') reject(new Error(data.message));
        else onUpdate(data);
      }
      function failed(event) { reject(new Error(event.message || 'The recognition worker failed to start.')); }

      worker.addEventListener('message', message);
      worker.addEventListener('error', failed);
      const copy = samples.slice();
      const modelBase = new URL(`${import.meta.env.BASE_URL}models/onnx/`, document.baseURI).href;
      worker.postMessage({ repository: model.repository, dtype: model.dtype, onnx: model.onnx, modelBase, samples: copy }, [copy.buffer]);
      return () => {
        worker.removeEventListener('message', message);
        worker.removeEventListener('error', failed);
      };
    });
  } catch (error) {
    worker.terminate();
    onnxWorker = undefined;
    throw error;
  }
}

async function loadVosk(source, signal) {
  const archive = new URL(`${import.meta.env.BASE_URL}${voskArchive(source)}`, document.baseURI).href;
  const response = await fetch(archive, { method: 'HEAD', signal });
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error('The Dutch Vosk model is missing. Run npm run download:vosk or deploy the full dist/ directory.');
  }

  const { Model } = await import('vosk-browser');
  signal.throwIfAborted();
  const model = new Model(archive, -1);
  try {
    await untilComplete(signal, 120_000, 'Loading the Vosk model timed out.', (resolve, reject) => {
      function loaded({ detail }) {
        if (detail.result) resolve();
        else reject(new Error('Vosk could not open the Dutch model archive.'));
      }
      function failed({ detail }) { reject(new Error(detail.error || 'The Vosk worker failed.')); }
      model.addEventListener('load', loaded);
      model.addEventListener('error', failed);
      return () => {
        model.removeEventListener('load', loaded);
        model.removeEventListener('error', failed);
      };
    });
    return model;
  } catch (error) {
    // This version of vosk-browser can only shut down a fully loaded native model.
    if (model.ready) model.terminate();
    else model.worker.terminate();
    throw error;
  }
}

async function recognizeWithVosk(model, samples, signal) {
  const recognizer = new model.KaldiRecognizer(SAMPLE_RATE);
  const segments = [];
  const chunkSize = SAMPLE_RATE / 2;
  let offset = 0;
  let flushing = false;

  try {
    return await untilComplete(signal, 120_000, 'Vosk transcription timed out.', (resolve, reject) => {
      function nextChunk() {
        if (offset >= samples.length) {
          flushing = true;
          recognizer.retrieveFinalResult();
          return;
        }
        const chunk = samples.subarray(offset, offset + chunkSize);
        offset += chunk.length;
        recognizer.acceptWaveformFloat(chunk, SAMPLE_RATE);
      }
      function result({ result: { text } }) {
        if (text) segments.push(text);
        if (flushing) resolve(segments.join(' '));
        else nextChunk();
      }
      function failed({ detail }) { reject(new Error(detail.error || 'The Vosk worker failed.')); }

      recognizer.on('partialresult', nextChunk);
      recognizer.on('result', result);
      model.addEventListener('error', failed);
      nextChunk();
      return () => model.removeEventListener('error', failed);
    });
  } finally {
    recognizer.remove();
  }
}

async function runVosk(model, samples, signal, onUpdate) {
  if (vosk?.source !== model.source) {
    vosk?.recognizerModel.terminate();
    vosk = undefined;
  }
  const warm = Boolean(vosk);
  const loadStarted = performance.now();
  try {
    if (!vosk) {
      onUpdate({ type: 'stage', stage: 'loading' });
      vosk = { source: model.source, recognizerModel: await loadVosk(model.source, signal) };
    }
    const loadMs = warm ? 0 : performance.now() - loadStarted;
    onUpdate({ type: 'stage', stage: 'transcribing' });
    const started = performance.now();
    const text = await recognizeWithVosk(vosk.recognizerModel, samples, signal);
    return { text, loadMs, warm, transcriptionMs: performance.now() - started };
  } catch (error) {
    vosk?.recognizerModel.terminate();
    vosk = undefined;
    throw error;
  }
}

export function transcribe(model, samples, signal, onUpdate) {
  if (model.repository || model.onnx) return runWorker(model, samples, signal, onUpdate);
  return runVosk(model, samples, signal, onUpdate);
}
