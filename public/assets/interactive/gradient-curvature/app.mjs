import { trajectory } from './model.mjs';
const rate = document.querySelector('#rate');
const fmt = value => value.toLocaleString('es-ES', { maximumFractionDigits: 3 });
function draw() {
  const path = trajectory(Number(rate.value), 20);
  const maximum = Math.max(...path.map(row => row.loss));
  document.querySelector('#curve').setAttribute('points', path.map(row => `${32 + row.step * 17.4},${208 - (row.loss / maximum) * 192}`).join(' '));
  document.querySelector('#scale').textContent = `Eje vertical: 0 a ${fmt(maximum)}; eje horizontal: pasos 0 a 20.`;
  const last = path.at(-1);
  document.querySelector('#summary').textContent = `Paso 20: x = ${fmt(last.x)}, y = ${fmt(last.y)}, L = ${fmt(last.loss)}.`;
  const body = document.querySelector('#rows'); body.replaceChildren();
  for (const row of path) {
    const tr = document.createElement('tr');
    for (const value of [row.step, row.x, row.y, row.loss]) {
      const td = document.createElement('td'); td.textContent = fmt(value); tr.append(td);
    }
    body.append(tr);
  }
}
rate.addEventListener('change', draw); draw();
