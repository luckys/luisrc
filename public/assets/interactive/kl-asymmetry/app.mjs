import { example } from './model.mjs';
const epsilon = document.querySelector('#epsilon');
const fmt = value => Number.isFinite(value) ? value.toLocaleString('es-ES', { maximumFractionDigits: 4 }) : 'infinito';
function draw() {
  const result = example(Number(epsilon.value));
  document.querySelector('#result').textContent = `KL(P‖Q): ${fmt(result.forward)} nats; KL(Q‖P): ${fmt(result.reverse)} nats.`;
  document.querySelector('#forward').setAttribute('width', 265 * Math.min(result.forward, 3) / 3);
  document.querySelector('#reverse').setAttribute('width', 265 * Math.min(result.reverse, 3) / 3);
}
epsilon.addEventListener('change', draw); draw();
