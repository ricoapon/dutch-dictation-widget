# dutch-dictation-widget

Use these instructions to add Dutch speech recognition to an existing plain HTML page. Preserve the page's style and use its existing text field or answer display. Replace any previous dictation iframe with the JavaScript integration below.

The public module is [widget.js](https://dutchdictationwidget.ricoapon.nl/widget.js). Use the absolute URL so the script loads from the widget site even when the exercise is hosted elsewhere. The widget runs Parakeet Redux in the browser using WebAssembly. The microphone audio stays on the device.

## Add dictation to a field

Place the script once on the page. Add the element where the dictation button belongs. Set `for` to the ID of a writable textarea or text input. The widget inserts text at the cursor, replaces selected text, and dispatches a bubbling `input` event.

```html
<script type="module" src="https://dutchdictationwidget.ricoapon.nl/widget.js"></script>
<dutch-dictation for="notes"></dutch-dictation>
<label for="notes">Notities</label>
<textarea id="notes"></textarea>
```

## Handle the transcript yourself

For an exercise or read-only display, omit `for` and listen for `dictation-result`. Use `event.detail.text` in the existing answer flow. Insert the transcript as text.

```html
<script type="module" src="https://dutchdictationwidget.ricoapon.nl/widget.js"></script>
<dutch-dictation id="exercise-dictation"></dutch-dictation>
<p id="answer" role="status"></p>

<script>
  document.getElementById('exercise-dictation').addEventListener('dictation-result', (event) => {
    document.getElementById('answer').textContent = event.detail.text || 'Geen tekst herkend.';
  });
</script>
```

Create the element when the exercise starts if the page has multiple screens. Keep it mounted between answers to reuse the initialized recognizer. Remove it when leaving the exercise to release its worker and microphone.

## Loading and events

The widget handles microphone permission, model download progress, and the recording controls. **Bereid dicteren voor** downloads and initializes the model. **Start dicteren** opens the microphone and **Stop met dicteren** transcribes the recording. The recording limit is 30 seconds.

Add `preload="idle"` to start downloading the approximately 153 MB model in the background. Browsers can reuse the cached files. Code that calls widget methods should first await `customElements.whenDefined('dutch-dictation')`. The `preload()` method downloads the files and `prepare()` also initializes the recognizer.

| Event | Fields on `event.detail` |
| --- | --- |
| `dictation-result` | `text`, which can be empty if no speech was recognized |
| `dictation-progress` | `loadedBytes`, `totalBytes` |
| `dictation-state` | `state`, `previous` |
| `dictation-error` | `phase`, `message`, `reason` |

To match the page's layout, set CSS custom properties on the element. For example, set `--dictation-button-width: 100%` for a full-width button or `--dictation-accent` for its color.

## Hosting

Serve the exercise over HTTPS or localhost for microphone access. The browser still asks the visitor for permission. The module, worker, AudioWorklet, WebAssembly, and model assets are loaded from the widget host. Cross-origin permission comes from the widget host's HTTP response headers. For a custom static host, serve these public files with `Access-Control-Allow-Origin: *`.

If the exercise already enforces a Content Security Policy, account for the widget origin in its script and connection policies, the bootstrap's `blob:` worker in `worker-src`, and WebAssembly compilation. Use the host's existing CSP configuration. Test from the exercise's served URL by preparing the widget, recording a short sentence, and checking the answer area.
