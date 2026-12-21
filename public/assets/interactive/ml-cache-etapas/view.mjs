import { simulate } from './model.mjs';
const policy = document.querySelector('#policy');
const change = document.querySelector('#change');
function render() {
  const result = simulate(policy.value, change.value);
  document.querySelector('#status').textContent = result.reused ? 'La clave coincide: se reutiliza el resultado previo.' : 'La clave cambia: se calcula un nuevo resultado.';
  document.querySelector('#output').textContent = `Resultado: [${result.output.join(', ')}]`;
}
policy.addEventListener('change', render);
change.addEventListener('change', render);
render();
