# Dutch Speech Lab

A static proof of concept for choosing a Dutch speech recognition engine. Give each model the same microphone recording or audio file and compare its transcript, model load time, transcription time, and optional word error rate. Speech audio stays in the browser.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`, in each browser. Record up to 30 seconds, or choose a short WAV/MP3. You can use the Dutch test sentence as the reference before recording it. Click **Transcribe audio**, then change the model and run again. The results table keeps runs for the current clip. Editing the reference recalculates word error rate for every row.

Run `npm run build` and then `npm run preview` to test the static output on port 4173. To test another device, serve the contents of `dist/` on an HTTPS static host. Microphone capture needs HTTPS or loopback. The page can also compare uploaded files in a browser without microphone access. [Secure context and microphone requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

## Vosk download and cache

The first `npm run dev` or `npm run build` downloads the compact Dutch model from Alpha Cephei and converts it to the archive format used by vosk-browser. Later runs reuse `public/models/vosk-model-small-nl-0.22-browser.tar.gz`. Vite copies it into `dist/models/` for deployment, and Git ignores the cached model. [Official model ZIP](https://alphacephei.com/vosk/models/vosk-model-small-nl-0.22.zip) · [vosk-browser model requirements](https://www.npmjs.com/package/vosk-browser)

If the download fails during development, Vite still starts with Whisper available. `npm run download:vosk` retries the download. A production build requires a cached Vosk model or a successful download.

## Models implemented

| Model | Approximate weights | What to evaluate |
| --- | ---: | --- |
| Whisper Tiny multilingual, q8 | 41 MB | Small Whisper download. Start here to measure whether startup, accuracy, and latency are acceptable on the weakest device. [ONNX files](https://huggingface.co/Xenova/whisper-tiny/tree/main/onnx) |
| Whisper Base multilingual, q8 | 77 MB | Compare on names, longer sentences, and speech with background noise to see whether the quality on your clips justifies the larger download. [ONNX files](https://huggingface.co/Xenova/whisper-base/tree/main/onnx) |
| Whisper Small multilingual, q8 | 249 MB | An option between Base and the larger models when CPU transcription time matters. [ONNX files](https://huggingface.co/Xenova/whisper-small/tree/main/onnx) |
| Whisper Medium multilingual, q8 | 776 MB | A larger model with a different decoder from Turbo. Try it on the same recordings when Tiny and Base make too many mistakes. [ONNX files](https://huggingface.co/Xenova/whisper-medium/tree/main/onnx) |
| Whisper Large v3 Turbo, q8 encoder and q4 decoder | 979 MB | Start here when accuracy matters and a download close to 1 GB is acceptable. Measure against Medium on your own Dutch clips. [ONNX files](https://huggingface.co/onnx-community/whisper-large-v3-turbo/tree/main/onnx) · [OpenAI model card](https://huggingface.co/openai/whisper-large-v3-turbo) |
| Vosk Small Dutch 0.22 | 39 MB official ZIP | Dutch-specific, with an incremental recognizer that could provide live partial text in a future library. The PoC scores its finalized transcript on the same clip as Whisper. [Official model list](https://alphacephei.com/vosk/models) · [vosk-browser API](https://www.npmjs.com/package/vosk-browser) |

All Whisper choices use multilingual checkpoints with the language set to Dutch and the task set to transcription. Transformers.js runs inference in a worker using single-threaded WebAssembly, so static hosting can work without cross-origin isolation. The size column describes the weights. Medium and Turbo can use considerably more memory than their download sizes, so test on the target devices. Dutch research also found that performance depends on speech and speaker characteristics. [OpenAI Whisper](https://github.com/openai/whisper) · [ONNX Runtime Web compatibility](https://onnxruntime.ai/docs/get-started/with-javascript/web.html) · [Dutch speaker study](https://www.degruyterbrill.com/document/doi/10.1515/phon-2025-0061/html)

Vite bundles Transformers.js, its WebAssembly runtime, and vosk-browser. Whisper fetches model files from Hugging Face. Vosk reads the prepared archive from the app's own origin. The microphone and uploaded files feed local inference. [Transformers.js installation](https://huggingface.co/docs/transformers.js/v3.8.1/en/installation) · [vosk-browser package](https://www.npmjs.com/package/vosk-browser)

## Other Dutch options

- **Dutch-tuned Whisper Small.** The `pplantinga/whisper-small-nl` model card reports fine-tuning on Dutch Common Voice. The KU Leuven `kul-speech-lab/whisper-small-nl-dy` model is another fine-tune worth inspecting for Flemish speech. Their published cards describe Python checkpoints. A browser trial would need a compatible ONNX export and a separate size and memory check. [Dutch Common Voice model](https://huggingface.co/pplantinga/whisper-small-nl) · [KU Leuven model](https://huggingface.co/kul-speech-lab/whisper-small-nl-dy)
- **Vosk Dutch 0.6.** Alpha Cephei lists a larger Dutch checkpoint at 860 MB under CC BY-NC-SA. Measure the compact model first if download size matters. [Official model list](https://alphacephei.com/vosk/models)
- **Browser SpeechRecognition.** This is a useful baseline in the original app. Availability and the platform's handling of audio vary across browsers. [Web Speech API compatibility](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition)

## Compare browsers

Use the same WAV and reference in Chrome, Edge, Firefox, and Safari where available. Include the device and browser version when recording results. Try at least one quiet clip and one typical clip from the intended speaker. If Flemish is relevant, include a Flemish speaker. Use a fresh profile to measure the first download, then rerun the same model to measure an initialized session.

- **Model load** measures initialization and any model download during the run. A browser or Vosk cache can make the first run in a tab faster. **Warm** means that the recognizer is already initialized in this tab. Only the most recently used Whisper model stays initialized to limit memory use.
- **Transcription** starts once the model has loaded. The input to all engines is mono 16 kHz PCM.
- **WER** divides word insertions, deletions, and substitutions by reference word count. The app ignores casing and punctuation for scoring. Spoken and written forms such as `twee` and `2` remain distinct. Insertions can make WER exceed 100 percent.

After device testing, the audio and recognition modules can become the basis of a versioned JavaScript module served by URL. A plain HTML page could import that module to provide record, stop, and transcript controls. The model choice should follow the timings and transcripts from the target browsers.
