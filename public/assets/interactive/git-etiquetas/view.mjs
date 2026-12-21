import { stages } from './model.mjs';
let index = 0;
const previous = document.querySelector('#previous');
const next = document.querySelector('#next');
function render() {
  const stage = stages[index];
  for (const field of ['title', 'local', 'remote', 'note']) document.querySelector(`#${field}`).textContent = stage[field];
  document.querySelector('#position').textContent = `${index + 1} de ${stages.length}`;
  previous.disabled = index === 0;
  next.disabled = index === stages.length - 1;
}
previous.addEventListener('click', () => { if (index > 0) { index--; render(); } });
next.addEventListener('click', () => { if (index < stages.length - 1) { index++; render(); } });
render();
