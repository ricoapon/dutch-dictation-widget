const repository = 'Olicorne/parakeet-tdt-0.6b-v3-redux-onnx';

export const modelDirectory = `models/onnx/${repository}/`;
export const modelSource = `https://huggingface.co/${repository}/resolve/main/`;

export const modelFiles = {
  config: ['config.json', 97],
  vocabulary: ['vocab.txt', 93_939],
  preprocessor: ['nemo128.onnx', 139_764],
  encoder: ['w2a8/encoder-model.w2a8.onnx.zst', 134_781_584],
  joint: ['int8/decoder_joint-model.int8.onnx', 18_203_490],
};

export const modelTotalBytes = Object.values(modelFiles).reduce((sum, [, size]) => sum + size, 0);
