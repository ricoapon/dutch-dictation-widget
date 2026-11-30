const messagePrefix = 'dutch-dictation-widget:';

export function connectEmbed(widget) {
  const query = new URLSearchParams(location.search);
  if (window.parent === window || query.get('embed') !== '1') return false;

  const parentOrigin = query.get('parentOrigin');
  try {
    const parent = new URL(parentOrigin);
    if (parent.origin !== parentOrigin || !['https:', 'http:'].includes(parent.protocol)) return false;
  } catch {
    return false;
  }

  document.documentElement.classList.add('embedded');
  function post(type, detail) {
    window.parent.postMessage({ type: messagePrefix + type, ...detail }, parentOrigin);
  }

  for (const type of ['progress', 'state', 'result', 'error']) {
    widget.addEventListener(`dictation-${type}`, ({ detail }) => post(type, detail));
  }

  const main = document.querySelector('main');
  new ResizeObserver(() => post('resize', { height: main.offsetHeight })).observe(main);
  return true;
}
