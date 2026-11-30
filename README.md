# dutch-dictation-widget

A Dutch dictation test that runs Parakeet Redux in the browser using WebAssembly. The widget adds each recording's text to a read-only transcript. Recordings stay on the device.

To add the widget to a plain HTML page, use the hosted JavaScript module and the `<dutch-dictation>` element. Give your AI assistant the [integration instructions](https://dutchdictationwidget.ricoapon.nl/AGENTS.md) together with your HTML. Vite publishes the module at `/widget.js` and the guide at `/AGENTS.md`.

## Run locally

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Open [the homepage](http://localhost:5173/). During idle time, the widget starts fetching the approximately 153 MB model and shows download progress. **Bereid dicteren voor** initializes the recognizer. **Start dicteren** opens the microphone, and **Stop met dicteren** adds the recognized text to the transcript. Recordings stop automatically at 30 seconds. Browsers can reuse the model via Cache Storage.

Run `npm run download:model` to serve the model locally from `static/models/`. An app without a local copy can fetch the files from Hugging Face at runtime. Microphone capture needs HTTPS or localhost. [Parakeet Redux model and attribution](https://huggingface.co/Olicorne/parakeet-tdt-0.6b-v3-redux-onnx)

## Deploy to GitHub Pages

Push the repository to GitHub and set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. The workflow runs on pushes to `main` or `master` and can be run manually from the Actions tab. It downloads the Redux model into the build, configures the Pages base path, and publishes `dist/` as one site. [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

To test the production build locally, run `npm run download:model`, `npm run build`, and `npm run preview`.
