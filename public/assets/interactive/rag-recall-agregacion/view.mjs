import { aggregate, data } from './model.mjs';
const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
const a = aggregate(data.queries, 'A', data.k);
const b = aggregate(data.queries, 'B', data.k);
const render = () => {
  const av = a[mode.value], bv = b[mode.value];
  document.querySelector('#a').value = av;
  document.querySelector('#b').value = bv;
  result.textContent = `A: ${(100 * av).toFixed(1)} %; B: ${(100 * bv).toFixed(1)} %. Consultas evaluadas: ${a.count}; sin relevantes etiquetados: ${a.skipped}.`;
};
mode.addEventListener('change', render);
render();
