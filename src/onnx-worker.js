import { decompress } from 'fzstd';
import { configureOrtWeb, createAsrModel } from 'onnx-asr-web';
import { SAMPLE_RATE } from './audio.js';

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
const nemo80 = { repo: 'ysdede/parakeet-tdt-0.6b-v2-onnx', file: 'nemo80.onnx' };
const sessionOptions = { executionProviders: ['wasm'] };
let modelFiles;
let recognizer;

async function readBytes(response, expectedSize, onProgress) {
  if (!onProgress || !response.body) return new Uint8Array(await response.arrayBuffer());

  const reader = response.body.getReader();
  let bytes = new Uint8Array(expectedSize);
  let offset = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    const end = offset + value.length;
    if (end > bytes.length) {
      const expanded = new Uint8Array(Math.max(end, bytes.length * 2));
      expanded.set(bytes);
      bytes = expanded;
    }
    bytes.set(value, offset);
    offset = end;
    onProgress(offset);
  }
  return bytes.subarray(0, offset);
}

async function download(modelBase, { repo, file }, expectedSize, onProgress) {
  const localUrl = new URL(`${repo}/${file}`, modelBase).href;
  const remoteUrl = `https://huggingface.co/${repo}/resolve/main/${file}`;
  const cache = await modelCache;
  const cached = (url) => cache?.match(url).catch(() => null);
  const localCache = await cached(localUrl);
  if (localCache) return new Uint8Array(await localCache.arrayBuffer());

  self.postMessage({ type: 'asset', file });
  let url = localUrl;
  let response = await fetch(localUrl).catch(() => null);
  if (!response?.ok || response.headers.get('content-type')?.includes('text/html')) {
    url = remoteUrl;
    const remoteCache = await cached(remoteUrl);
    if (remoteCache) return new Uint8Array(await remoteCache.arrayBuffer());
    try {
      response = await fetch(remoteUrl);
    } catch {
      throw new Error(`Could not download ${file} from Hugging Face. Check your connection and retry.`);
    }
    if (!response.ok) throw new Error(`Hugging Face returned HTTP ${response.status} for ${file}.`);
  }

  const bytes = await readBytes(response, expectedSize, onProgress);
  if (cache) await cache.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}

async function loadFiles({ kind, repo, weights, fileBytes }, modelBase) {
  const parakeet = kind === 'tdt';
  const files = {
    config: { repo, file: 'config.json' },
    vocabulary: { repo, file: 'vocab.txt' },
    preprocessor: parakeet ? { repo, file: 'nemo128.onnx' } : nemo80,
    encoder: { repo, file: weights },
  };
  if (parakeet) files.joint = { repo, file: 'int8/decoder_joint-model.int8.onnx' };

  const loaded = {};
  const totalBytes = fileBytes && Object.values(fileBytes).reduce((a, b) => a + b, 0);
  let completedBytes = 0;
  let lastUpdate = -Infinity;

  for (const [key, resource] of Object.entries(files)) {
    const { file } = resource;
    const expectedSize = fileBytes?.[file];
    function progress(bytes, force = false) {
      const now = performance.now();
      if (!force && now - lastUpdate < 80) return;
      lastUpdate = now;
      const loadedBytes = Math.min(totalBytes, completedBytes + Math.min(bytes, expectedSize));
      self.postMessage({ type: 'progress', file, loadedBytes, totalBytes, progress: loadedBytes / totalBytes * 100 });
    }
    loaded[key] = await download(modelBase, resource, expectedSize, totalBytes ? progress : undefined);
    if (totalBytes) {
      progress(expectedSize, true);
      completedBytes += expectedSize;
    }
  }
  return loaded;
}

async function createRecognizer({ kind }, files) {
  const parakeet = kind === 'tdt';
  const urls = [];
  function modelUrl(bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    urls.push(url);
    return url;
  }

  try {
    return await createAsrModel({
      modelType: parakeet ? 'nemo-conformer-tdt' : 'nemo-conformer-ctc',
      decoderKind: parakeet ? 'tdt' : 'ctc',
      config: JSON.parse(decoder.decode(files.config)),
      vocabularyText: decoder.decode(files.vocabulary),
      preprocessorModel: modelUrl(files.preprocessor),
      encoderModel: modelUrl(parakeet ? decompress(files.encoder) : files.encoder),
      decoderJointModel: parakeet ? modelUrl(files.joint) : undefined,
      sessionOptions,
    });
  } finally {
    for (const url of urls) URL.revokeObjectURL(url);
  }
}

self.addEventListener('message', async ({ data: { action = 'transcribe', onnx, modelBase, samples } }) => {
  try {
    const warm = Boolean(recognizer);
    const loadStarted = performance.now();
    if (!recognizer) modelFiles ??= await loadFiles(onnx, modelBase);
    if (action === 'preload') {
      self.postMessage({ type: 'preloaded' });
      return;
    }

    if (!recognizer) {
      self.postMessage({ type: 'stage', stage: 'loading' });
      recognizer = await createRecognizer(onnx, modelFiles);
      modelFiles = undefined;
    }
    if (action === 'prepare') {
      self.postMessage({ type: 'prepared' });
      return;
    }

    const loadMs = warm ? 0 : performance.now() - loadStarted;
    self.postMessage({ type: 'stage', stage: 'transcribing' });
    const started = performance.now();
    const result = await recognizer.transcribeSamples(samples, SAMPLE_RATE);
    self.postMessage({ type: 'result', text: result.text.trim(), loadMs, warm, transcriptionMs: performance.now() - started });
  } catch (error) {
    const detail = String(error?.message ?? error);
    const message = /bad_alloc|out of memory|failed to allocate memory/i.test(detail)
      ? 'WebAssembly could not allocate enough memory. Try a smaller model.'
      : detail;
    self.postMessage({ type: 'error', message });
  }
});
