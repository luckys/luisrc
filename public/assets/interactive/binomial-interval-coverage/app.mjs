import { wilson, coverage } from './model.mjs';
const successes = document.querySelector('#success'), probability = document.querySelector('#probability');
const fmt = value => value.toLocaleString('es-ES', { maximumFractionDigits: 2 });
const ns = 'http://www.w3.org/2000/svg', points = document.querySelector('#points');
for (let i = 0; i <= 100; i++) {
  const dot = document.createElementNS(ns, 'circle');
  dot.setAttribute('cx', 30 + 340 * i / 100); dot.setAttribute('cy', 185 - 150 * coverage(i / 100)); dot.setAttribute('r', 2); points.append(dot);
}
function draw() {
  const k = Number(successes.value), p = Number(probability.value), [low, high] = wilson(k);
  document.querySelector('#success-value').textContent = k;
  document.querySelector('#probability-value').textContent = fmt(p);
  document.querySelector('#interval').textContent = `Wilson nominal 95 %: [${fmt(low * 100)} %, ${fmt(high * 100)} %].`;
  document.querySelector('#coverage').textContent = `Con p = ${fmt(p)}, cobertura exacta del procedimiento: ${fmt(coverage(p) * 100)} %.`;
  const marker = document.querySelector('#marker'); marker.setAttribute('x1', 30 + 340 * p); marker.setAttribute('x2', 30 + 340 * p);
}
successes.addEventListener('input', draw); probability.addEventListener('input', draw); draw();
