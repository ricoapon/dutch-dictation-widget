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
  { id: 'vosk-nl', name: 'Vosk Small Dutch', detail: 'Dutch · vosk-browser · WebAssembly', size: '~39 MB' },
];

export const VOSK_ARCHIVE = 'models/vosk-model-small-nl-0.22-browser.tar.gz';
