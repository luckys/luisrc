import { calculate } from './model.mjs';
const last = document.querySelector('#last');
function draw() {
  const result = calculate(Number(last.value));
  document.querySelector('#summary').textContent = `p95 A: ${result.local_a} ms; p95 B: ${result.local_b} ms; promedio: ${result.average} ms; p95 global: ${result.global} ms.`;
  document.querySelector('#buckets').textContent = `Conteos: hasta 10 ms: ${result.counts[0]}; más de 10 hasta 100 ms: ${result.counts[1]}; más de 100 ms: ${result.counts[2]}.`;
  result.counts.forEach((count, i) => {
    const bar = document.querySelector(`#bar${i}`);
    bar.setAttribute('y', 175 - count * 3.5);
    bar.setAttribute('height', count * 3.5);
  });
}
last.addEventListener('change', draw); draw();
