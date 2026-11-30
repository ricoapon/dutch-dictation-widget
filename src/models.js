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

export const MODELS = [
  { id: 'whisper-tiny', name: 'Whisper Tiny', detail: 'Multilingual · Transformers.js · q8', size: '~41 MB', repository: 'Xenova/whisper-tiny' },
  { id: 'whisper-base', name: 'Whisper Base', detail: 'Multilingual · Transformers.js · q8', size: '~77 MB', repository: 'Xenova/whisper-base' },
  { id: 'whisper-small', name: 'Whisper Small', detail: 'Multilingual · Transformers.js · q8', size: '~249 MB', repository: 'Xenova/whisper-small' },
  { id: 'whisper-medium', name: 'Whisper Medium', detail: 'Multilingual · Transformers.js · q4', size: '~680 MB', repository: 'Xenova/whisper-medium', dtype: 'q4' },
  {
    id: 'whisper-large-v3-turbo',
    name: 'Whisper Large v3 Turbo',
    detail: 'Multilingual · Transformers.js · q8 encoder, q4 decoder',
    size: '~979 MB',
    repository: 'onnx-community/whisper-large-v3-turbo',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q4' },
  },
  ...VOSK_MODELS,
];

export function voskArchive(source) {
  return `models/${source}-browser.tar.gz`;
}
