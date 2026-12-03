import { analyze } from './model.mjs';
const slider = document.querySelector('#scale');
const data = document.querySelector('#data');
const ns = 'http://www.w3.org/2000/svg';
const format = value => value.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function draw() {
  const scale = Number(slider.value), result = analyze(scale);
  document.querySelector('#factor').textContent = format(scale);
  data.replaceChildren();
  if (result.direction !== 'tie') {
    const line = document.createElementNS(ns, 'line');
    for (const [key, value] of Object.entries(result.direction === 'x'
      ? { x1: 32, y1: 200, x2: 368, y2: 200 }
      : { x1: 200, y1: 32, x2: 200, y2: 368 })) line.setAttribute(key, value);
    line.setAttribute('class', 'principal'); data.append(line);
  }
  for (const [x, y] of result.points) {
    const dot = document.createElementNS(ns, 'circle');
    dot.setAttribute('cx', 200 + x * 42); dot.setAttribute('cy', 200 - y * 42); dot.setAttribute('r', 6); data.append(dot);
  }
  const label = { x: 'eje X', y: 'eje Y', tie: 'empate, sin dirección única' }[result.direction];
  document.querySelector('#result').textContent = `Primera dirección: ${label}. Varianza X: ${format(result.variance_x)}; varianza Y: ${format(result.variance_y)}; varianza retenida: ${format(result.retained * 100)} %.`;
}
slider.addEventListener('input', draw);
draw();
