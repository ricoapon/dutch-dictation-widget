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
let recognizer;

async function download(modelBase, repo, file) {
  const local = await fetch(new URL(`${repo}/${file}`, modelBase)).catch(() => null);
  if (local?.ok && !local.headers.get('content-type')?.includes('text/html')) {
    return new Uint8Array(await local.arrayBuffer());
  }
  const url = `https://huggingface.co/${repo}/resolve/main/${file}`;
  const cache = await modelCache;
  const cached = await cache?.match(url).catch(() => null);
  if (cached) return new Uint8Array(await cached.arrayBuffer());

  self.postMessage({ type: 'asset', file });
  let response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(`Could not download ${file} from Hugging Face. Check your connection and retry.`);
  }
  if (!response.ok) throw new Error(`Hugging Face returned HTTP ${response.status} for ${file}.`);
  const bytes = await response.arrayBuffer();
  if (cache) await cache.put(url, new Response(bytes)).catch(() => {});
  return new Uint8Array(bytes);
}

async function createRecognizer({ kind, repo, weights }, modelBase) {
  const parakeet = kind === 'tdt';
  const config = JSON.parse(decoder.decode(await download(modelBase, repo, 'config.json')));
  const vocabularyText = decoder.decode(await download(modelBase, repo, 'vocab.txt'));
  const urls = [];
  function modelUrl(bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    urls.push(url);
    return url;
  }

  try {
    const preprocessor = parakeet ? { repo, file: 'nemo128.onnx' } : nemo80;
    const preprocessorModel = modelUrl(await download(modelBase, preprocessor.repo, preprocessor.file));
    const encoder = await download(modelBase, repo, weights);
    const encoderModel = modelUrl(parakeet ? decompress(encoder) : encoder);
    const decoderJointModel = parakeet ? modelUrl(await download(modelBase, repo, 'int8/decoder_joint-model.int8.onnx')) : undefined;
    self.postMessage({ type: 'stage', stage: 'loading' });
    return await createAsrModel({
      modelType: parakeet ? 'nemo-conformer-tdt' : 'nemo-conformer-ctc',
      decoderKind: parakeet ? 'tdt' : 'ctc',
      config,
      vocabularyText,
      preprocessorModel,
      encoderModel,
      decoderJointModel,
      sessionOptions,
    });
  } finally {
    for (const url of urls) URL.revokeObjectURL(url);
  }
}

self.addEventListener('message', async ({ data: { onnx, modelBase, samples } }) => {
  try {
    const warm = Boolean(recognizer);
    const loadStarted = performance.now();
    if (!recognizer) {
      self.postMessage({ type: 'stage', stage: 'loading' });
      recognizer = await createRecognizer(onnx, modelBase);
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
