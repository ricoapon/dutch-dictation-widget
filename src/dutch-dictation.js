import { MAX_SECONDS, openMicrophone } from './audio.js';
import { modelTotalBytes } from './model.js';
import workerAsset from './onnx-worker.js?worker&url';

const modelBase = new URL(import.meta.env.DEV ? '../' : './', import.meta.url).href;
const toMB = (bytes) => Math.round(bytes / 1_000_000);
const replies = { preload: 'preloaded', prepare: 'prepared', transcribe: 'result' };
const states = {
  idle: ['Bereid dicteren voor', `Eenmalige download van ongeveer ${toMB(modelTotalBytes)} MB.`],
  downloading: ['Bereid dicteren voor', 'Spraakmodel downloaden…'],
  downloaded: ['Bereid dicteren voor', 'Spraakmodel gedownload.'],
  initializing: ['Even wachten…', 'Spraakherkenning wordt voorbereid…'],
  ready: ['Start dicteren', 'Klaar om te dicteren.'],
  microphone: ['Even wachten…', 'Microfoon openen…'],
  recording: ['Stop met dicteren', `Spreek nu. Je kunt maximaal ${MAX_SECONDS} seconden opnemen.`],
  transcribing: ['Even wachten…', 'Je opname wordt omgezet naar tekst…'],
  error: ['Probeer opnieuw', 'Dicteren is niet gelukt.'],
};

const template = document.createElement('template');
template.innerHTML = `
  <style>
    :host { display: block; font: inherit; color: inherit; }
    [hidden] { display: none !important; }
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 9px;
      width: var(--dictation-button-width, auto);
      min-height: 52px;
      font: inherit;
      font-weight: 700;
      padding: 14px 18px;
      border: 0;
      border-radius: 12px;
      background: var(--dictation-accent, #70458b);
      color: #fff;
      cursor: pointer;
    }
    @media (hover: hover) {
      button:hover:not(:disabled) { filter: brightness(.9); }
    }
    button[data-recording] { background: #9a3651; }
    button[data-recording]::before {
      content: '';
      width: 8px;
      height: 8px;
      flex: none;
      border-radius: 50%;
      background: currentColor;
    }
    button:focus-visible { outline: 3px solid var(--dictation-accent, #70458b); outline-offset: 3px; }
    button:disabled { opacity: .72; cursor: wait; }
    p, .download { color: var(--dictation-muted, #71677a); font-size: .94em; }
    p { margin: 10px 0 0; }
    progress { width: var(--dictation-progress-width, min(100%, 400px)); height: 12px; accent-color: var(--dictation-accent, #70458b); }
    .download { display: grid; gap: 4px; margin-top: 8px; }
  </style>
  <button type="button"></button>
  <p id="status" role="status"></p>
  <div class="download" hidden>
    <progress aria-label="Voortgang van de download"></progress>
    <span class="download-size" aria-hidden="true"></span>
  </div>
`;

export class DutchDictation extends HTMLElement {
  #state = 'idle';
  #worker;
  #workerBootstrap;
  #pending;
  #preloadJob;
  #prepareJob;
  #downloaded = false;
  #ready = false;
  #capture;
  #cancelIdle;
  #connection = 0;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open', delegatesFocus: true });
    root.append(template.content.cloneNode(true));
    root.querySelector('button').addEventListener('click', () => {
      const action = this.#capture ? this.stop() : this.#ready ? this.start() : this.prepare();
      void action.catch(() => {});
    });
    this.#showState('idle');
  }

  connectedCallback() {
    if (this.getAttribute('preload') === 'idle') {
      const preload = () => void this.preload().catch(() => {});
      if (window.requestIdleCallback) {
        const id = window.requestIdleCallback(preload, { timeout: 1200 });
        this.#cancelIdle = () => window.cancelIdleCallback(id);
      } else {
        const id = setTimeout(preload, 250);
        this.#cancelIdle = () => clearTimeout(id);
      }
    }
  }

  disconnectedCallback() {
    this.#connection++;
    this.#cancelIdle?.();
    const capture = this.#capture;
    this.#capture = undefined;
    if (capture) void capture.stop().catch(() => {});
    this.#resetModel();
    this.#preloadJob = undefined;
    this.#prepareJob = undefined;
    this.#showState('idle');
  }

  get state() { return this.#state; }

  preload() {
    if (!this.isConnected) return Promise.reject(new DOMException('Dictation widget is disconnected.', 'AbortError'));
    if (this.#preloadJob) return this.#preloadJob;
    if (this.#downloaded) return Promise.resolve();
    const connection = this.#connection;
    const job = Promise.resolve().then(async () => {
      if (connection !== this.#connection) return;
      try {
        this.#showState('downloading');
        this.#showProgress(0, modelTotalBytes);
        await this.#request('preload');
        if (connection !== this.#connection) return;
        this.#downloaded = true;
        this.#showState('downloaded');
      } catch (error) {
        if (connection === this.#connection) this.#modelFailure(error);
        throw error;
      } finally {
        if (this.#preloadJob === job) this.#preloadJob = undefined;
      }
    });
    this.#preloadJob = job;
    return job;
  }

  prepare() {
    if (this.#prepareJob) return this.#prepareJob;
    if (this.#ready) return Promise.resolve();
    const connection = this.#connection;
    const job = (async () => {
      try {
        await this.preload();
        if (connection !== this.#connection) return;
        this.#showState('initializing');
        try {
          await this.#request('prepare');
          if (connection !== this.#connection) return;
          this.#ready = true;
          this.#showState('ready');
        } catch (error) {
          if (connection === this.#connection) this.#modelFailure(error);
          throw error;
        }
      } finally {
        if (this.#prepareJob === job) this.#prepareJob = undefined;
      }
    })();
    this.#prepareJob = job;
    return job;
  }

  async start() {
    if (!this.#ready || !['ready', 'error'].includes(this.#state)) return;
    const connection = this.#connection;
    this.#showState('microphone');
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
        throw new Error('Voor de microfoon is HTTPS of localhost en een recente browser nodig.');
      }
      if (this.hasAttribute('for') && !this.#target()) {
        throw new Error('Het tekstveld voor dit dicteerknopje is niet beschikbaar.');
      }
      const capture = await openMicrophone((seconds) => {
        if (seconds >= MAX_SECONDS && this.#capture) void this.stop().catch(() => {});
      });
      if (connection !== this.#connection) {
        void capture.stop().catch(() => {});
        return;
      }
      this.#capture = capture;
      this.#showState('recording');
    } catch (error) {
      if (connection === this.#connection) {
        const message = error.name === 'NotAllowedError'
          ? 'Geef in je browser toestemming voor de microfoon en probeer opnieuw.'
          : error.message;
        this.#showError('microphone', message, error.message);
      }
      throw error;
    }
  }

  async stop() {
    const capture = this.#capture;
    if (!capture) return;
    const connection = this.#connection;
    this.#capture = undefined;
    this.#showState('transcribing');
    try {
      const samples = await capture.stop();
      if (connection !== this.#connection) return;
      const { text } = await this.#request('transcribe', samples).catch((error) => {
        if (connection === this.#connection) this.#resetModel();
        throw error;
      });
      if (connection !== this.#connection) return;
      if (text) this.#insert(text);
      const message = text ? 'Je tekst is klaar. Je kunt opnieuw dicteren.' : 'Geen spraak herkend. Probeer het nog eens.';
      this.#showState('ready', message);
      this.#emit('dictation-result', { text });
      return text;
    } catch (error) {
      if (connection === this.#connection) {
        this.#showError('transcribing', 'Je opname kon niet worden verwerkt. Probeer opnieuw.', error.message);
      }
      throw error;
    }
  }

  #target() {
    const root = this.getRootNode();
    const target = root.getElementById?.(this.getAttribute('for'));
    if (typeof target?.setRangeText !== 'function' || target.selectionStart === null || target.disabled || target.readOnly) return null;
    return target;
  }

  #insert(text) {
    const target = this.#target();
    if (!target) return;
    const { value, selectionStart: start, selectionEnd: end } = target;
    const prefix = start > 0 && /\S/.test(value[start - 1]) ? ' ' : '';
    const suffix = end < value.length && /[\p{L}\p{N}]/u.test(value[end]) ? ' ' : '';
    target.setRangeText(`${prefix}${text}${suffix}`, start, end, 'end');
    target.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  }

  #request(action, samples) {
    if (!this.isConnected) throw new DOMException('Dictation widget is disconnected.', 'AbortError');
    if (!this.#worker) {
      const script = new URL(workerAsset, import.meta.url);
      if (script.origin !== window.origin) {
        // The worker entry must share the page's origin. Its module import can use CORS.
        this.#workerBootstrap = URL.createObjectURL(new Blob(
          [`import ${JSON.stringify(script.href)};`],
          { type: 'text/javascript' },
        ));
      }
      this.#worker = new Worker(this.#workerBootstrap ?? script.href, { type: 'module' });
      this.#worker.addEventListener('message', () => this.#releaseWorkerBootstrap(), { once: true });
      this.#worker.addEventListener('message', ({ data }) => {
        if (data.type === 'progress') this.#showProgress(data.loadedBytes, data.totalBytes);
        if (data.type === 'error') this.#pending?.reject(new Error(data.message));
        if (data.type === this.#pending?.reply) this.#pending.resolve(data);
      });
      this.#worker.addEventListener('error', (event) => this.#pending?.reject(new Error(event.message || 'Spraakherkenning kon niet starten.')));
    }
    const worker = this.#worker;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => finish(reject, new Error('Spraakherkenning duurde te lang.')), 300_000);
      const finish = (settle, value) => {
        clearTimeout(timeout);
        this.#pending = undefined;
        settle(value);
      };
      this.#pending = { reply: replies[action], resolve: (value) => finish(resolve, value), reject: (error) => finish(reject, error) };
      try {
        worker.postMessage({ action, modelBase, samples }, samples ? [samples.buffer] : []);
      } catch (error) {
        finish(reject, error);
      }
    });
  }

  #resetModel() {
    this.#pending?.reject(new DOMException('Recognition stopped.', 'AbortError'));
    this.#worker?.terminate();
    this.#worker = undefined;
    this.#releaseWorkerBootstrap();
    this.#downloaded = false;
    this.#ready = false;
  }

  #releaseWorkerBootstrap() {
    if (!this.#workerBootstrap) return;
    URL.revokeObjectURL(this.#workerBootstrap);
    this.#workerBootstrap = undefined;
  }

  #modelFailure(error) {
    const phase = this.#state;
    this.#resetModel();
    const message = phase === 'downloading'
      ? 'Het spraakmodel kon niet worden gedownload. Controleer je verbinding en probeer opnieuw.'
      : 'Spraakherkenning kon niet worden gestart. Probeer opnieuw.';
    this.#showError(phase, message, error.message);
  }

  #showError(phase, message, reason) {
    this.#showState('error', message);
    this.#emit('dictation-error', { phase, message, reason });
  }

  #showState(state, message = states[state][1]) {
    const previous = this.#state;
    this.#state = state;
    const button = this.shadowRoot.querySelector('button');
    button.textContent = states[state][0];
    button.disabled = ['initializing', 'microphone', 'transcribing'].includes(state);
    button.toggleAttribute('data-recording', state === 'recording');
    this.shadowRoot.querySelector('#status').textContent = message;
    this.shadowRoot.querySelector('.download').hidden = state !== 'downloading';
    if (state !== previous) this.#emit('dictation-state', { state, previous });
  }

  #showProgress(loadedBytes, totalBytes) {
    const progress = this.shadowRoot.querySelector('progress');
    progress.max = totalBytes;
    progress.value = loadedBytes;
    this.shadowRoot.querySelector('.download-size').textContent = `${toMB(loadedBytes)} van ${toMB(totalBytes)} MB`;
    this.#emit('dictation-progress', { loadedBytes, totalBytes });
  }

  #emit(name, detail) {
    if (this.isConnected) this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }
}

if (!customElements.get('dutch-dictation')) customElements.define('dutch-dictation', DutchDictation);
