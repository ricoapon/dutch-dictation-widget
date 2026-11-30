export const SAMPLE_RATE = 16_000;
export const MAX_SECONDS = 30;

function validateLength(samples, sampleRate) {
  if (samples / sampleRate > MAX_SECONDS) {
    throw new Error(`Choose a clip of ${MAX_SECONDS} seconds or less.`);
  }
  if (samples === 0) throw new Error('The recording is empty.');
}

export async function decodeFile(file) {
  if (file.size > 50 * 1024 * 1024) throw new Error('Choose an audio file under 50 MB.');

  const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  let buffer;
  try {
    buffer = await decoder.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('This browser could not decode the file. Try a WAV or MP3.');
  }
  validateLength(buffer.length, buffer.sampleRate);

  const mono = new Float32Array(buffer.length);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    for (let i = 0; i < mono.length; i++) mono[i] += samples[i] / buffer.numberOfChannels;
  }
  return mono;
}

async function resample(samples, sourceRate) {
  validateLength(samples.length, sourceRate);
  if (sourceRate === SAMPLE_RATE) return samples;

  const length = Math.round(samples.length * SAMPLE_RATE / sourceRate);
  const context = new OfflineAudioContext(1, Math.max(1, length), SAMPLE_RATE);
  const buffer = context.createBuffer(1, samples.length, sourceRate);
  buffer.copyToChannel(samples, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  return (await context.startRendering()).getChannelData(0);
}

export async function openMicrophone(onProgress) {
  const context = new AudioContext();
  const chunks = [];
  const maxFrames = MAX_SECONDS * context.sampleRate;
  let frameCount = 0;
  let stream;
  let source;
  let capture;
  let stopPromise;
  let flush;

  async function close() {
    stream?.getTracks().forEach((track) => track.stop());
    source?.disconnect();
    capture?.disconnect();
    capture?.port.close();
    if (context.state !== 'closed') await context.close();
  }

  try {
    await context.resume();
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    await context.audioWorklet.addModule(new URL('./capture-worklet.js', import.meta.url));
    source = context.createMediaStreamSource(stream);
    capture = new AudioWorkletNode(context, 'speech-capture');
    capture.port.onmessage = ({ data }) => {
      if (data === 'flushed') {
        flush?.();
        return;
      }
      const samples = data.subarray(0, maxFrames - frameCount);
      if (samples.length === 0) return;
      chunks.push(samples);
      frameCount += samples.length;
      onProgress(frameCount / context.sampleRate);
    };
    source.connect(capture).connect(context.destination);
  } catch (error) {
    await close();
    throw error;
  }

  async function finish() {
    try {
      // A suspended audio context may never answer the flush message.
      await new Promise((resolve) => {
        const timeout = setTimeout(resolve, 250);
        flush = () => {
          clearTimeout(timeout);
          resolve();
        };
        capture.port.postMessage('flush');
      });
      const samples = new Float32Array(frameCount);
      let offset = 0;
      for (const chunk of chunks) {
        samples.set(chunk, offset);
        offset += chunk.length;
      }
      return await resample(samples, context.sampleRate);
    } finally {
      await close();
    }
  }

  return { stop: () => (stopPromise ??= finish()) };
}

export function createPlayback(samples) {
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  view.setUint32(0, 0x52494646); // RIFF
  view.setUint32(4, bytes.byteLength - 8, true);
  view.setUint32(8, 0x57415645); // WAVE
  view.setUint32(12, 0x666d7420); // fmt
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(36, 0x64617461); // data
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + 2 * i, sample * (sample < 0 ? 32768 : 32767), true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}
