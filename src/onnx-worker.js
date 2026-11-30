import { decompress } from 'fzstd';
import { configureOrtWeb, createAsrModel } from 'onnx-asr-web';
import { SAMPLE_RATE } from './audio.js';
import { modelDirectory, modelFiles, modelSource, modelTotalBytes } from './model.js';

configureOrtWeb({
  numThreads: 1,
  proxy: false,
  wasmPaths: {
    mjs: new URL('../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs', import.meta.url).href,
    wasm: new URL('../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm', import.meta.url).href,
  },
});

const decoder = new TextDecoder();
const modelCache = globalThis.caches?.open('dutch-speech-onnx-v1').catch(() => null);
const sessionOptions = { executionProviders: ['wasm'] };
let downloadedFiles;
let recognizer;

async function readBytes(response, expectedSize, onProgress) {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());

  const reader = response.body.getReader();
  const bytes = new Uint8Array(expectedSize);
  let offset = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const end = offset + value.length;
    if (end > bytes.length) {
      await reader.cancel();
      throw new Error('The model file exceeded the expected size.');
    }
    bytes.set(value, offset);
    offset = end;
    onProgress(offset);
  }
  return bytes.subarray(0, offset);
}

async function download(modelBase, file, expectedSize, onProgress) {
  const localUrl = new URL(`${modelDirectory}${file}`, modelBase).href;
  const remoteUrl = new URL(file, modelSource).href;
  const cache = await modelCache;
  async function cached(url) {
    const response = await cache?.match(url).catch(() => null);
    if (!response) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength === expectedSize) return bytes;
    await cache.delete(url).catch(() => {});
    return null;
  }

  const localCache = await cached(localUrl);
  if (localCache) return localCache;

  let url = localUrl;
  let response = await fetch(localUrl).catch(() => null);
  if (!response?.ok || response.headers.get('content-type')?.includes('text/html')) {
    url = remoteUrl;
    const remoteCache = await cached(remoteUrl);
    if (remoteCache) return remoteCache;
    try {
      response = await fetch(remoteUrl);
    } catch {
      throw new Error(`Could not download ${file} from Hugging Face. Check your connection and retry.`);
    }
    if (!response.ok) throw new Error(`Hugging Face returned HTTP ${response.status} for ${file}.`);
  }

  const bytes = await readBytes(response, expectedSize, onProgress);
  if (bytes.byteLength !== expectedSize) throw new Error(`Incomplete download for ${file}.`);
  if (cache) await cache.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}

async function loadFiles(modelBase) {
  const loaded = {};
  let completedBytes = 0;
  let lastUpdate = -Infinity;

  for (const [key, [file, expectedSize]] of Object.entries(modelFiles)) {
    function progress(bytes, force = false) {
      const now = performance.now();
      if (!force && now - lastUpdate < 80) return;
      lastUpdate = now;
      self.postMessage({ type: 'progress', loadedBytes: completedBytes + bytes, totalBytes: modelTotalBytes });
    }
    loaded[key] = await download(modelBase, file, expectedSize, (bytes) => {
      if (bytes < expectedSize) progress(bytes);
    });
    progress(expectedSize, true);
    completedBytes += expectedSize;
  }
  return loaded;
}

async function createRecognizer(files) {
  const urls = [];
  function modelUrl(bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    urls.push(url);
    return url;
  }

  try {
    return await createAsrModel({
      modelType: 'nemo-conformer-tdt',
      decoderKind: 'tdt',
      config: JSON.parse(decoder.decode(files.config)),
      vocabularyText: decoder.decode(files.vocabulary),
      preprocessorModel: modelUrl(files.preprocessor),
      encoderModel: modelUrl(decompress(files.encoder)),
      decoderJointModel: modelUrl(files.joint),
      sessionOptions,
    });
  } finally {
    for (const url of urls) URL.revokeObjectURL(url);
  }
}

self.addEventListener('message', async ({ data: { action, modelBase, samples } }) => {
  try {
    if (action === 'preload') {
      if (!recognizer) downloadedFiles ??= await loadFiles(modelBase);
      self.postMessage({ type: 'preloaded' });
      return;
    }

    if (action === 'prepare') {
      recognizer ??= await createRecognizer(downloadedFiles);
      downloadedFiles = undefined;
      self.postMessage({ type: 'prepared' });
      return;
    }

    const result = await recognizer.transcribeSamples(samples, SAMPLE_RATE);
    self.postMessage({ type: 'result', text: result.text.trim() });
  } catch (error) {
    const detail = String(error?.message ?? error);
    const message = /bad_alloc|out of memory|failed to allocate memory/i.test(detail)
      ? 'WebAssembly could not allocate enough memory for Parakeet Redux.'
      : detail;
    self.postMessage({ type: 'error', message });
  }
});
