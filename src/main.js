import './dutch-dictation.js';

const widget = document.querySelector('dutch-dictation');
const transcript = document.getElementById('transcript');

widget.addEventListener('dictation-result', ({ detail: { text } }) => {
  if (!text) return;
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  transcript.append(paragraph);
});
