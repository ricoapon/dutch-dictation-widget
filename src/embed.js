import './dutch-dictation.js';

const messagePrefix = 'dutch-dictation-widget:';

function getParentOrigin() {
  const origin = new URLSearchParams(location.search).get('parentOrigin');
  try {
    const parent = new URL(origin);
    if (parent.origin === origin && ['https:', 'http:'].includes(parent.protocol)) return origin;
  } catch {
    return null;
  }
  return null;
}

const parentOrigin = getParentOrigin();

if (window.parent === window || !parentOrigin) {
  document.getElementById('embed-status').hidden = false;
} else {
  const template = document.getElementById('dictation-embed');
  template.replaceWith(template.content);
  const widget = document.querySelector('dutch-dictation');
  function post(type, detail) {
    window.parent.postMessage({ type: messagePrefix + type, ...detail }, parentOrigin);
  }

  for (const type of ['progress', 'state', 'result', 'error']) {
    widget.addEventListener(`dictation-${type}`, ({ detail }) => post(type, detail));
  }

  const main = document.querySelector('main');
  new ResizeObserver(() => post('resize', { height: main.offsetHeight })).observe(main);
}
