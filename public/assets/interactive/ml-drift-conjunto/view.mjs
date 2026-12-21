import { scenario } from './model.mjs';
const slider = document.querySelector('#swaps');
function render() {
  const k = Number(slider.value), result = scenario(k);
  document.querySelector('#count').textContent = String(k);
  for (const pair of ['00', '01', '10', '11']) document.querySelector(`#c${pair}`).textContent = String(result.counts[pair]);
  document.querySelector('#marginals').textContent = `X = 1: ${result.xOnes}/${result.total}; Y = 1: ${result.yOnes}/${result.total}. Ambas distribuciones marginales siguen iguales.`;
  document.querySelector('#metrics').textContent = `Iguales: ${result.equal}/${result.total}; correlación: ${result.correlation.toFixed(2)}; accuracy: ${result.correctConstantZero}/${result.total}.`;
}
slider.addEventListener('input', render);
render();
