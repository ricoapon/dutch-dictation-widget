# dutch-dictation-widget

Use these instructions to add a Dutch dictation button to an existing plain HTML page. Preserve the page's style and use its existing text field or transcript display when there is one.

The hosted widget lives at **https://dutchdictationwidget.ricoapon.nl/**. Use this absolute URL even when this file was pasted into chat. The widget runs Parakeet Redux in the browser using WebAssembly. The microphone recording stays in the browser. The widget sends the recognized text to the enclosing page.

## Integration

Embed the hosted app as an iframe. The enclosing page should have an HTTPS URL. Localhost also works for development. Open the page through a web server so it has an origin. Keep `allow="microphone"` on the iframe and let the widget handle the microphone permission prompt, recording controls, model download, and progress bar.

Use this example as a starting point. It adds one paragraph per recording to a read-only transcript.

```html
<iframe
  id="dictation-widget"
  title="Nederlandse dicteerknop"
  allow="microphone"
  style="display:block;width:100%;height:170px;border:0"
></iframe>
<div id="dictation-transcript" role="log" aria-label="Transcriptie"></div>

<script>
  const frame = document.getElementById('dictation-widget');
  const transcript = document.getElementById('dictation-transcript');
  const widgetUrl = new URL('https://dutchdictationwidget.ricoapon.nl/');
  widgetUrl.searchParams.set('embed', '1');
  widgetUrl.searchParams.set('parentOrigin', window.location.origin);

  window.addEventListener('message', (event) => {
    if (event.origin !== widgetUrl.origin || event.source !== frame.contentWindow) return;
    const message = event.data;
    if (!message || typeof message !== 'object') return;

    if (message.type === 'dutch-dictation-widget:resize' && Number.isFinite(message.height)) {
      frame.style.height = Math.max(52, Math.min(500, Math.ceil(message.height))) + 'px';
    }

    if (message.type === 'dutch-dictation-widget:result' && typeof message.text === 'string' && message.text) {
      const paragraph = document.createElement('p');
      paragraph.textContent = message.text;
      transcript.append(paragraph);
    }
  });

  frame.src = widgetUrl.href;
</script>
```

If the page already has a textarea or text input, route `message.text` to that field. Update its value or use `setRangeText()` to insert it at the cursor, then dispatch a bubbling `input` event if the page listens for edits. For ordinary HTML elements, set `textContent` or append text nodes.

Keep both message checks in the example. `parentOrigin` is the exact origin of the enclosing page, including its port when applicable. A page with a Content Security Policy must allow `https://dutchdictationwidget.ricoapon.nl` as a frame source. If the page sets a restrictive microphone Permissions Policy, it must also allow the widget origin.

## Optional events

The widget sends messages with the following fields. Each message has a `type` prefixed by `dutch-dictation-widget:`.

| Suffix | Fields | Meaning |
| --- | --- | --- |
| `result` | `text` | Final transcript of one recording. Empty text means no speech was recognized. |
| `resize` | `height` | Height of the widget in CSS pixels. |
| `progress` | `loadedBytes`, `totalBytes` | Progress of the first model load, including cached files. The model is about 153 MB. |
| `state` | `state`, `previous` | Current and previous state. Values are `idle`, `downloading`, `downloaded`, `initializing`, `ready`, `microphone`, `recording`, `transcribing`, and `error`. |
| `error` | `phase`, `message`, `reason` | Failing phase, Dutch user-facing message, and technical detail. |

On first load, the widget preloads the model and shows its progress. **Bereid dicteren voor** initializes it, **Start dicteren** opens the microphone, and **Stop met dicteren** returns the recognized text. Each recording can last up to 30 seconds. The browser can reuse the cached model on subsequent visits.
