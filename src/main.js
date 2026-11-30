import './dutch-dictation.js';
import { connectEmbed } from './embed.js';

const widget = document.querySelector('dutch-dictation');

if (!connectEmbed(widget)) {
  const transcript = document.getElementById('transcript');
  widget.addEventListener('dictation-result', ({ detail: { text } }) => {
    if (!text) return;
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    transcript.append(paragraph);
  });
}
