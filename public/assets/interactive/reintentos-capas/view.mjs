import { simulate } from './model.mjs';
const attempts = document.querySelector('#attempts');
const limit = document.querySelector('#limit');
function render() {
  const n = Number(attempts.value);
  const result = simulate([n, n, n], limit.value === 'none' ? null : Number(limit.value));
  for (const [id, value] of ['api', 'service', 'backend'].map((name, i) => [name, result.counts[i]])) document.querySelector(`#${id}`).textContent = String(value);
  document.querySelector('#status').textContent = `Una solicitud produjo ${result.backendCalls} llamadas al backend.`;
  document.querySelector('#detail').textContent = `Máximo sin límite adicional: ${result.maxPossible}. Los intentos incluyen la primera llamada.`;
}
attempts.addEventListener('change', render);
limit.addEventListener('change', render);
render();
