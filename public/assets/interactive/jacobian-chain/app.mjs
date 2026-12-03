import { evaluate } from './model.mjs';
const x = document.querySelector('#x'), y = document.querySelector('#y');
const format = value => (Object.is(value, -0) ? 0 : value).toLocaleString('es-ES', { maximumFractionDigits: 2 });
function draw() {
  const xv = Number(x.value), yv = Number(y.value), result = evaluate(xv, yv);
  document.querySelector('#x-value').textContent = format(xv);
  document.querySelector('#y-value').textContent = format(yv);
  document.querySelector('#intermediate').textContent = `u = (${result.intermediate.map(format).join(', ')}).`;
  document.querySelector('#jacobian').textContent = `Jacobiano de f: [${result.jacobian.map(row => `[${row.map(format).join(', ')}]`).join(', ')}].`;
  document.querySelector('#outer').textContent = `Derivada de g: [${result.outer.map(format).join(', ')}].`;
  document.querySelector('#gradient').textContent = `Gradiente de L: (${result.gradient.map(format).join(', ')}).`;
  document.querySelector('#loss').textContent = `L = ${format(result.loss)}.`;
}
x.addEventListener('input', draw); y.addEventListener('input', draw); draw();
