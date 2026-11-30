# Dutch Speech Lab

A static proof of concept for choosing a Dutch speech recognition engine. Give each model the same microphone recording or audio file and compare its transcript, model load time, transcription time, and optional word error rate. Speech audio stays in the browser.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open [the dictation demo](http://localhost:5173/dictation.html) or use the demo link on the lab homepage. The demo recreates the purple styling of the [Talent voor Taal reference page](https://talentvoortaal.ricoapon.nl/assets/taaltempo_in_de_zorg_versie4.html).

To compare models, open the root URL printed by Vite in each browser. Record up to 30 seconds, or choose a short WAV/MP3. You can use the Dutch test sentence as the reference before recording it. Click **Transcribe audio**, then change the model and run again. The results table keeps runs for the current clip. Editing the reference recalculates word error rate for every row.

Run `npm run build` and then `npm run preview` to test the static output on port 4173. To test another device, serve the contents of `dist/` on an HTTPS static host. Microphone capture needs HTTPS or loopback. The page can also compare uploaded files in a browser without microphone access. [Secure context and microphone requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

## Add the dictation widget to plain HTML

Run `npm run build:widget`. Upload the **contents** of `dist-widget/` into `/speech/v1/` on the HTML page's HTTPS origin. Keep the relative paths intact so the module can load its worker and WebAssembly runtime. Node.js is used for the build. The deployed site is static.

```html
<script type="module" src="/speech/v1/redux.js"></script>
<dutch-dictation for="notes"></dutch-dictation>
<label for="notes">Notities</label>
<textarea id="notes"></textarea>
```

By default, **Bereid dicteren voor** starts the first model download of about 153 MB. The widget draws the progress bar and shows a separate initialization status. **Start dicteren** opens the microphone. **Stop met dicteren** transcribes the recording locally and inserts the text at the cursor in the field named by `for`, replacing any selected text and firing its `input` event. Recordings stop automatically at 30 seconds.

The demo adds `preload="idle"` so the browser starts fetching the model when the page is idle. A host can also call `widget.preload()`, which resolves after the model files are available. `widget.prepare()` fetches any missing files and initializes the recognizer. Both methods leave the microphone closed. The widget exposes its current state as `widget.state`. The following events bubble and their payloads are on `event.detail`.

| Event | Payload |
| --- | --- |
| `dictation-progress` | `{ loadedBytes, totalBytes }` for the Redux model files, including cached bytes |
| `dictation-state` | `{ state, previous }`. States include `idle`, `downloading`, `downloaded`, `initializing`, `ready`, `microphone`, `recording`, `transcribing`, and `error`. |
| `dictation-result` | `{ text }`, which can be empty if no speech was recognized. Omit `for` to handle the text entirely in your own listener. |
| `dictation-error` | `{ phase, message, reason }` with a Dutch message and technical details |

The widget build includes the five Redux model files if present in `public/models/onnx/Olicorne/parakeet-tdt-0.6b-v3-redux-onnx/`. It otherwise fetches the weights from Hugging Face at runtime. The browser reuses model files via Cache Storage when available. If the browser clears site data, it fetches them again. Keep `ATTRIBUTION.txt` alongside the local weights when uploading them. [Parakeet Redux ONNX and model attribution](https://huggingface.co/Olicorne/parakeet-tdt-0.6b-v3-redux-onnx)

## Vosk download and cache

The first `npm run dev` or `npm run build` downloads the compact and dynamic-graph Dutch models from Alpha Cephei and converts them to the archive format used by vosk-browser. Later runs reuse the archives in `public/models/`. Vite copies them into `dist/models/` for deployment, and Git ignores the cached models. [Official model downloads](https://alphacephei.com/vosk/models) · [vosk-browser model requirements](https://www.npmjs.com/package/vosk-browser)

If a download fails during development, Vite still starts with the available engines. `npm run download:vosk` retries missing downloads. A production build needs both Vosk archives in the cache.

## Models implemented

| Model | Approximate weights | What to evaluate |
| --- | ---: | --- |
| Whisper Tiny multilingual, q8 | 41 MB | Small Whisper download. Start here to measure whether startup, accuracy, and latency are acceptable on the weakest device. [ONNX files](https://huggingface.co/Xenova/whisper-tiny/tree/main/onnx) |
| Whisper Base multilingual, q8 | 77 MB | Compare on names, longer sentences, and speech with background noise to see whether the quality on your clips justifies the larger download. [ONNX files](https://huggingface.co/Xenova/whisper-base/tree/main/onnx) |
| Whisper Small multilingual, q8 | 249 MB | An option between Base and the larger models when CPU transcription time matters. [ONNX files](https://huggingface.co/Xenova/whisper-small/tree/main/onnx) |
| Whisper Large v3 Turbo, q8 encoder and q4 decoder | 979 MB | An option when a download close to 1 GB and longer CPU transcription are acceptable. Compare its accuracy and latency with Small on your own Dutch clips. [ONNX files](https://huggingface.co/onnx-community/whisper-large-v3-turbo/tree/main/onnx) · [OpenAI model card](https://huggingface.co/openai/whisper-large-v3-turbo) |
| Vosk Small Dutch 0.22 | 39 MB official ZIP | Dutch-specific, with an incremental recognizer that could provide live partial text in a future library. The PoC scores its finalized transcript on the same clip as Whisper. [Official model list](https://alphacephei.com/vosk/models) · [vosk-browser API](https://www.npmjs.com/package/vosk-browser) |
| Vosk Dutch 0.6 dynamic graph | 100 MB official ZIP | A larger Dutch option. The published results show lower error rates than the compact model on MLS and VoxPopuli and higher error rates on the Common Voice and TV sets. Alpha Cephei lists it under CC BY-NC-SA. [Official model list and benchmarks](https://alphacephei.com/vosk/models) |
| Dutch FastConformer INT8 | 132 MB | NVIDIA's Dutch model with punctuation and capitalization, using the CTC export. [ONNX files](https://huggingface.co/OpenVoiceOS/stt_nl_fastconformer_hybrid_large_pc_onnx) |
| Dutch Citrinet FP32 | 142 MB | Dutch-specific CTC model from NeonGecko. [ONNX files](https://huggingface.co/OpenVoiceOS/neongeckocom-stt_nl_citrinet_512_gamma_0_25_onnx) |
| Parakeet Redux | 153 MB compressed transfer | 2-bit encoder and 8-bit decoder. The encoder is fetched as Zstandard and expanded in the worker. The model files occupy about 208 MB uncompressed. [ONNX files](https://huggingface.co/Olicorne/parakeet-tdt-0.6b-v3-redux-onnx) |

All Whisper choices use multilingual checkpoints with the language set to Dutch and the task set to transcription. Transformers.js runs inference in a worker using single-threaded WebAssembly, so static hosting can work without cross-origin isolation. The size column describes the weights. Inference can use considerably more memory than the download size, so test on the target devices. Dutch research also found that performance depends on speech and speaker characteristics. [OpenAI Whisper](https://github.com/openai/whisper) · [ONNX Runtime Web large-model limits](https://onnxruntime.ai/docs/tutorials/web/large-models.html) · [Dutch speaker study](https://www.degruyterbrill.com/document/doi/10.1515/phon-2025-0061/html)

Vite bundles the recognition libraries and their WebAssembly runtimes. Whisper, FastConformer, Citrinet, and Redux can download models from Hugging Face when selected. FastConformer, Citrinet, and Redux reuse those downloads through the browser Cache API when available. Vosk reads the prepared archive from the app's own origin. The microphone and uploaded files feed local inference. [Transformers.js](https://huggingface.co/docs/transformers.js/v3.8.1/en/installation) · [onnx-asr-web](https://github.com/SanderGi/onnx-asr-web) · [vosk-browser](https://www.npmjs.com/package/vosk-browser)

You can serve the three new ONNX models from your own host by placing their files under `public/models/onnx/<owner>/<repository>/<file>`. Keep the exporter’s original file names and subdirectories. The lab prefers those files and downloads missing ones from Hugging Face. Vite copies the local model directory into `dist/`, and Git ignores the binaries.

## Other Dutch options

- **Dutch-tuned Whisper Small.** The `pplantinga/whisper-small-nl` model card reports fine-tuning on Dutch Common Voice. The KU Leuven `kul-speech-lab/whisper-small-nl-dy` model is another fine-tune worth inspecting for Flemish speech. Their published cards describe Python checkpoints. A browser trial would need a compatible ONNX export and a separate size and memory check. [Dutch Common Voice model](https://huggingface.co/pplantinga/whisper-small-nl) · [KU Leuven model](https://huggingface.co/kul-speech-lab/whisper-small-nl-dy)
- **Whisper Medium.** Both the q8 and q4 exports loaded in the browser and failed during inference in the lab. A newer ONNX Runtime reproduced the failure and reported `std::bad_alloc`. Medium is better suited to a native benchmark for now. [Medium weights](https://huggingface.co/Xenova/whisper-medium/tree/main/onnx) · [ONNX Runtime Web large-model limits](https://onnxruntime.ai/docs/tutorials/web/large-models.html)
- **Vosk Dutch 0.6 full graph.** Alpha Cephei lists the full graph at 860 MB under CC BY-NC-SA. Native Vosk is an option for testing it on a desktop or server. [Official model list](https://alphacephei.com/vosk/models)
- **faster-whisper.** SYSTRAN runs Whisper through CTranslate2 on native CPU or GPU. Connecting it to this HTML app would require a local or hosted service that receives audio. [faster-whisper](https://github.com/SYSTRAN/faster-whisper) · [CTranslate2 platforms](https://opennmt.net/CTranslate2/installation.html)
- **Browser SpeechRecognition.** This is a useful baseline in the original app. Availability and the platform's handling of audio vary across browsers. [Web Speech API compatibility](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)

## Compare browsers

Use the same WAV and reference in Chrome, Edge, Firefox, and Safari where available. Include the device and browser version when recording results. Try at least one quiet clip and one typical clip from the intended speaker. If Flemish is relevant, include a Flemish speaker. Use a fresh profile to measure the first download, then rerun the same model to measure an initialized session.

- **Model load** measures initialization and any model download during the run. A browser or Vosk cache can make the first run in a tab faster. **Warm** means that the recognizer is already initialized in this tab. The lab keeps one ONNX model and one Vosk model initialized at a time.
- **Transcription** starts once the model has loaded. The input to all engines is mono 16 kHz PCM.
- **WER** divides word insertions, deletions, and substitutions by reference word count. The app ignores casing and punctuation for scoring. Spoken and written forms such as `twee` and `2` remain distinct. Insertions can make WER exceed 100 percent.
