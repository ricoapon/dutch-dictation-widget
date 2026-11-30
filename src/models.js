export const VOSK_MODELS = [
  { id: 'vosk-nl', name: 'Vosk Small Dutch', detail: 'Dutch · WebAssembly', size: '~39 MB', source: 'vosk-model-small-nl-0.22' },
  {
    id: 'vosk-nl-graph',
    name: 'Vosk Dutch 0.6',
    detail: 'Dutch · dynamic graph · WebAssembly',
    size: '~100 MB',
    source: 'vosk-model-nl-spraakherkenning-0.6-lgraph',
  },
];

export const REDUX_MODEL = {
  id: 'parakeet-redux', name: 'Parakeet Redux', detail: 'Multilingual · compressed 2-bit encoder', size: '~153 MB download',
  onnx: {
    kind: 'tdt',
    repo: 'Olicorne/parakeet-tdt-0.6b-v3-redux-onnx',
    weights: 'w2a8/encoder-model.w2a8.onnx.zst',
    fileBytes: {
      'config.json': 97,
      'vocab.txt': 93_939,
      'nemo128.onnx': 139_764,
      'w2a8/encoder-model.w2a8.onnx.zst': 134_781_584,
      'int8/decoder_joint-model.int8.onnx': 18_203_490,
    },
  },
};

export const MODELS = [
  { id: 'whisper-tiny', name: 'Whisper Tiny', detail: 'Multilingual · Transformers.js · q8', size: '~41 MB', repository: 'Xenova/whisper-tiny' },
  { id: 'whisper-base', name: 'Whisper Base', detail: 'Multilingual · Transformers.js · q8', size: '~77 MB', repository: 'Xenova/whisper-base' },
  { id: 'whisper-small', name: 'Whisper Small', detail: 'Multilingual · Transformers.js · q8', size: '~249 MB', repository: 'Xenova/whisper-small' },
  {
    id: 'whisper-large-v3-turbo',
    name: 'Whisper Large v3 Turbo',
    detail: 'Multilingual · Transformers.js · q8 encoder, q4 decoder',
    size: '~979 MB',
    repository: 'onnx-community/whisper-large-v3-turbo',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q4' },
  },
  ...VOSK_MODELS,
  {
    id: 'fastconformer-nl', name: 'Dutch FastConformer', detail: 'Dutch · ONNX · INT8', size: '~132 MB',
    onnx: { kind: 'nemo-ctc', repo: 'OpenVoiceOS/stt_nl_fastconformer_hybrid_large_pc_onnx', weights: 'model.int8.onnx' },
  },
  {
    id: 'citrinet-nl', name: 'Dutch Citrinet', detail: 'Dutch · ONNX · FP32', size: '~142 MB',
    onnx: { kind: 'nemo-ctc', repo: 'OpenVoiceOS/neongeckocom-stt_nl_citrinet_512_gamma_0_25_onnx', weights: 'model.onnx' },
  },
  REDUX_MODEL,
];

export function voskArchive(source) {
  return `models/${source}-browser.tar.gz`;
}
