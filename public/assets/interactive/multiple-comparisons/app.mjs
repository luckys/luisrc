import { familyError } from './model.mjs';
const count = document.querySelector('#count'), dependence = document.querySelector('#dependence');
const fmt = value => value.toLocaleString('es-ES', { maximumFractionDigits: 2 });
function draw() {
  const n = Number(count.value), kind = dependence.value;
  const raw = familyError(n, 0.05, kind, false), adjusted = familyError(n, 0.05, kind, true);
  document.querySelector('#count-value').textContent = n;
  document.querySelector('#result').textContent = `Al menos un rechazo falso: sin ajuste ${fmt(raw * 100)} %; con Bonferroni ${fmt(adjusted * 100)} %.`;
  document.querySelector('#raw').setAttribute('width', 280 * raw);
  document.querySelector('#adjusted').setAttribute('width', 280 * adjusted);
}
count.addEventListener('input', draw); dependence.addEventListener('change', draw); draw();
