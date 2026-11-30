class SpeechCapture extends AudioWorkletProcessor {
  buffer = new Float32Array(2048);
  offset = 0;
  active = true;

  constructor() {
    super();
    this.port.onmessage = () => {
      this.active = false;
      if (this.offset > 0) this.send();
      this.port.postMessage('flushed');
    };
  }

  send() {
    const samples = this.buffer.subarray(0, this.offset);
    this.port.postMessage(samples, [samples.buffer]);
    this.buffer = new Float32Array(2048);
    this.offset = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!this.active || !channel) return true;
    // Leave the worklet output silent so the microphone is never played live.
    for (const sample of channel) {
      this.buffer[this.offset++] = sample;
      if (this.offset === this.buffer.length) this.send();
    }
    return true;
  }
}

registerProcessor('speech-capture', SpeechCapture);
