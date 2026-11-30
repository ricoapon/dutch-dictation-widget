# dutch-dictation-widget

Use these instructions to add a Dutch dictation button to an existing plain HTML page. Preserve the page's style and use its existing text field or transcript display when there is one.

The public iframe endpoint is **https://dutchdictationwidget.ricoapon.nl/embed.html**. Use this absolute URL even when this file was pasted into chat. The widget runs Parakeet Redux in the browser using WebAssembly. The microphone recording stays in the browser. The widget sends the recognized text to the enclosing page.

## Integration

Serve the enclosing HTML over HTTPS or through a localhost web server. Open that URL in a normal browser tab. A downloaded file opened with `file://` or an AI preview with an opaque origin cannot receive widget messages. Test the final HTML at its served URL.

Keep `allow="microphone"` on the iframe. Set `parentOrigin` on the `/embed.html` URL to the enclosing page's actual origin, including any port. For an exercise served from Talent voor Taal, use `https://dutchdictationwidget.ricoapon.nl/embed.html?parentOrigin=https%3A%2F%2Ftalentvoortaal.ricoapon.nl`.

The website root is the standalone **Dicteertest** demo. Use `/embed.html` for new integrations. Test it from inside the enclosing page. A working embed shows the dictation controls and sends a `dutch-dictation-widget:resize` message. If an existing exercise shows the **Dicteertest** heading, update its iframe URL to `/embed.html` and check that the widget site's latest build is deployed.

Use the example below as a starting point. It shows the frame after a verified resize message and adds one paragraph per recording to a read-only transcript.

```html
<iframe
  id="dictation-widget"
  title="Nederlandse dicteerknop"
  allow="microphone"
  style="display:block;width:100%;height:170px;border:0;visibility:hidden"
></iframe>
<p id="dictation-status" role="status"></p>
<div id="dictation-transcript" role="log" aria-label="Transcriptie"></div>

<script>
  (() => {
    const frame = document.getElementById('dictation-widget');
    const status = document.getElementById('dictation-status');
    const transcript = document.getElementById('dictation-transcript');
    const parentOrigin = window.origin;

    if (!window.isSecureContext || !['https:', 'http:'].includes(location.protocol) ||
        parentOrigin === 'null' || parentOrigin !== location.origin) {
      frame.remove();
      status.textContent = 'Open deze pagina via HTTPS of localhost om te dicteren.';
      return;
    }

    const widgetUrl = new URL('https://dutchdictationwidget.ricoapon.nl/embed.html');
    widgetUrl.searchParams.set('parentOrigin', parentOrigin);

    status.textContent = 'Dicteerknop laden…';
    const timeout = setTimeout(() => {
      frame.remove();
      status.textContent = 'De dicteerknop kon niet worden geladen. Vernieuw de pagina en probeer opnieuw.';
    }, 15000);

    window.addEventListener('message', (event) => {
      if (!frame.isConnected || event.origin !== widgetUrl.origin || event.source !== frame.contentWindow) return;
      const message = event.data;
      if (!message || typeof message !== 'object') return;

      if (message.type === 'dutch-dictation-widget:resize' && Number.isFinite(message.height) && message.height > 0) {
        clearTimeout(timeout);
        frame.style.height = Math.max(52, Math.min(500, Math.ceil(message.height))) + 'px';
        frame.style.visibility = 'visible';
        status.textContent = '';
      }

      if (message.type === 'dutch-dictation-widget:result' && typeof message.text === 'string' && message.text) {
        const paragraph = document.createElement('p');
        paragraph.textContent = message.text;
        transcript.append(paragraph);
      }
    });

    frame.src = widgetUrl.href;
  })();
</script>
```

If the page already has a textarea or text input, route `message.text` to that field. Update its value or use `setRangeText()` to insert it at the cursor, then dispatch a bubbling `input` event if the page listens for edits. For ordinary HTML elements, set `textContent` or append text nodes.

Keep both message checks in the example. A page with a Content Security Policy must allow `https://dutchdictationwidget.ricoapon.nl` as a frame source. If the page sets a restrictive microphone Permissions Policy, it must also allow the widget origin.

For exercise pages, send the confirmed result to the existing answer display. If the iframe is created on demand, start the timeout when assigning its `src` and clear it when removing the iframe.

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
