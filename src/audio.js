export const SAMPLE_RATE = 16_000;
export const MAX_SECONDS = 30;

async function resample(samples, sourceRate) {
  if (samples.length === 0) throw new Error('De opname is leeg.');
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
