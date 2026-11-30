import { createPlayback, decodeFile, MAX_SECONDS, openMicrophone, SAMPLE_RATE } from './audio.js';
import { transcribe } from './engines.js';
import { wordErrorRate } from './metrics.js';
import { MODELS } from './models.js';

const $ = (id) => document.getElementById(id);
const recordButton = $('record');
const fileInput = $('file');
const chooseFile = $('choose-file');
const reference = $('reference');
const modelGroup = $('models');
const backend = $('backend');
const runButton = $('run');
const cancelButton = $('cancel');
const playback = $('playback');
const progress = $('progress');
const sample = 'Vanmiddag fiets ik naar de bibliotheek om twee boeken terug te brengen.';
const hasMic = Boolean(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode);
const hasDecoder = Boolean(window.OfflineAudioContext);
const hasWasm = typeof WebAssembly === 'object';
const hasWebGPU = Boolean(navigator.gpu);
const seconds = (ms) => `${(ms / 1000).toFixed(2)} s`;
const percent = (ratio) => new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(ratio);

let audio;
let audioUrl;
let recording;
let preparingAudio = false;
let currentRun;
const results = [];

for (const [name, available] of [['Microphone', hasMic], ['WebAssembly', hasWasm], ['WebGPU', hasWebGPU]]) {
  const item = document.createElement('li');
  item.textContent = `${name} ${available ? 'detected' : 'unavailable'}`;
  item.classList.toggle('unavailable', !available);
  $('capabilities').append(item);
}

for (const [index, model] of MODELS.entries()) {
  const label = document.createElement('label');
  label.className = 'model';
  label.innerHTML = '<input name="model" type="radio"><span><span class="model-name"></span><span class="model-detail"></span></span><span class="model-size"></span>';
  const radio = label.querySelector('input');
  radio.value = model.id;
  radio.checked = index === 0;
  label.querySelector('.model-name').textContent = model.name;
  label.querySelector('.model-detail').textContent = model.detail;
  label.querySelector('.model-size').textContent = model.size;
  modelGroup.append(label);
}
backend.querySelector('[value="webgpu"]').disabled = !hasWebGPU;

function selectedModel() {
  return MODELS.find(({ id }) => id === modelGroup.querySelector(':checked').value);
}

function status(id, message, error = false) {
  const target = $(id);
  target.textContent = message;
  target.dataset.error = error;
}

function syncControls() {
  const audioBusy = preparingAudio || Boolean(recording);
  const running = Boolean(currentRun);
  recordButton.disabled = !hasMic || !hasDecoder || preparingAudio || running;
  recordButton.textContent = recording ? 'Stop recording' : 'Record microphone';
  chooseFile.disabled = !hasDecoder || audioBusy || running;
  runButton.disabled = !audio || !hasWasm || audioBusy || running;
  cancelButton.hidden = !running;
  modelGroup.disabled = running;
  backend.disabled = running || !selectedModel().repository;
  $('clear').disabled = running;
}

function addCell(row, text, tag = 'td', className = '') {
  const cell = document.createElement(tag);
  cell.className = className;
  cell.textContent = text;
  row.append(cell);
  return cell;
}

function renderResults() {
  const body = $('results');
  body.replaceChildren();
  for (const result of results) {
    const row = document.createElement('tr');
    const name = addCell(row, result.name, 'th');
    name.scope = 'row';
    addCell(name, result.runtime, 'span', 'result-detail');
    const transcript = addCell(row, result.text || 'No speech recognized.', 'td', 'transcript');
    if (result.text) transcript.lang = 'nl';
    addCell(row, result.warm ? 'Warm' : seconds(result.loadMs));
    addCell(row, seconds(result.transcriptionMs));
    const wer = wordErrorRate(reference.value, result.text);
    addCell(row, wer === null ? '—' : percent(wer));
    body.append(row);
  }
  const hasResults = results.length > 0;
  $('result-table').hidden = !hasResults;
  $('results-empty').hidden = hasResults;
  $('clear').hidden = !hasResults;
}

function setAudio(samples, label) {
  audio = samples;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = URL.createObjectURL(createPlayback(samples));
  playback.src = audioUrl;
  playback.hidden = false;
  status('audio-status', `${label} · ${(samples.length / SAMPLE_RATE).toFixed(1)} s · 16 kHz mono`);
  status('run-status', 'Choose a model and transcribe this clip.');
  results.length = 0;
  renderResults();
}

async function stopRecording() {
  const capture = recording;
  recording = undefined;
  preparingAudio = true;
  syncControls();
  status('audio-status', 'Preparing the recording…');
  try {
    setAudio(await capture.stop(), 'Microphone recording');
  } catch (error) {
    status('audio-status', error.message, true);
  } finally {
    preparingAudio = false;
    syncControls();
  }
}

recordButton.addEventListener('click', async () => {
  if (recording) {
    await stopRecording();
    return;
  }

  preparingAudio = true;
  syncControls();
  playback.pause();
  status('audio-status', 'Opening the microphone…');
  try {
    let previousSecond = 0;
    recording = await openMicrophone((elapsed) => {
      if (!recording) return;
      const wholeSeconds = Math.floor(elapsed);
      if (wholeSeconds >= MAX_SECONDS) void stopRecording();
      else if (wholeSeconds !== previousSecond) {
        status('audio-status', `Recording… ${wholeSeconds} / ${MAX_SECONDS} s`);
        previousSecond = wholeSeconds;
      }
    });
    status('audio-status', `Recording… 0 / ${MAX_SECONDS} s`);
  } catch (error) {
    const message = error.name === 'NotAllowedError'
      ? 'Microphone access was denied. Allow it in your browser or choose an audio file.'
      : `Could not open the microphone. ${error.message}`;
    status('audio-status', message, true);
  } finally {
    preparingAudio = false;
    syncControls();
  }
});

chooseFile.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (!file) return;

  preparingAudio = true;
  syncControls();
  status('audio-status', 'Decoding audio…');
  try {
    setAudio(await decodeFile(file), file.name);
  } catch (error) {
    status('audio-status', error.message, true);
  } finally {
    preparingAudio = false;
    syncControls();
  }
});

function showRunUpdate(model, update) {
  if (update.type === 'progress') {
    progress.hidden = false;
    progress.value = update.progress;
    status('run-status', `Loading ${update.file} · ${Math.round(update.progress)}%`);
    return;
  }
  progress.hidden = true;
  status('run-status', update.stage === 'loading' ? `Loading ${model.name}…` : `${model.name} is transcribing…`);
}

runButton.addEventListener('click', async () => {
  const model = selectedModel();
  const device = model.repository ? backend.value : 'wasm';
  const runtime = device === 'webgpu' ? 'WebGPU' : 'WebAssembly';
  const controller = new AbortController();
  currentRun = controller;
  syncControls();
  status('run-status', `Starting ${model.name}…`);
  try {
    const result = await transcribe(model, device, audio, controller.signal, (update) => showRunUpdate(model, update));
    results.push({ ...result, name: model.name, runtime });
    renderResults();
    status('run-status', `${model.name} finished in ${seconds(result.transcriptionMs)}.`);
  } catch (error) {
    const retry = device === 'webgpu' ? ' Try WebAssembly in this browser.' : '';
    if (controller.signal.aborted) status('run-status', 'Run cancelled.');
    else status('run-status', `${model.name} failed. ${error.message || error}${retry}`, true);
  } finally {
    currentRun = undefined;
    progress.hidden = true;
    syncControls();
  }
});

modelGroup.addEventListener('change', syncControls);
cancelButton.addEventListener('click', () => currentRun?.abort());
reference.addEventListener('input', renderResults);
$('sample-reference').addEventListener('click', () => {
  reference.value = sample;
  renderResults();
  reference.focus();
});
$('clear').addEventListener('click', () => {
  results.length = 0;
  renderResults();
  runButton.focus();
});

if (!hasMic) status('audio-status', 'Microphone recording requires HTTPS or localhost and AudioWorklet support.');
if (!hasWasm) status('run-status', 'This browser does not expose WebAssembly.', true);
syncControls();
