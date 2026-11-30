import './dutch-dictation.js';

const transcript = document.getElementById('transcript');

document.querySelector('dutch-dictation').addEventListener('dictation-result', ({ detail: { text } }) => {
  if (!text) return;
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  transcript.append(paragraph);
});
