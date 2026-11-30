import './dutch-dictation.js';

if (window.parent !== window) {
  const embed = new URL('embed.html', document.baseURI);
  embed.search = location.search;
  location.replace(embed.href);
} else {
  const demo = document.getElementById('dictation-demo');
  demo.replaceWith(demo.content);
  const widget = document.querySelector('dutch-dictation');
  const transcript = document.getElementById('transcript');
  widget.addEventListener('dictation-result', ({ detail: { text } }) => {
    if (!text) return;
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    transcript.append(paragraph);
  });
}
