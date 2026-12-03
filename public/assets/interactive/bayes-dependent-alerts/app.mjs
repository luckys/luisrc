import { posterior } from './model.mjs';
const slider = document.querySelector('#coupling');
const format = value => value.toLocaleString('es-ES', { maximumFractionDigits: 2 });
function draw() {
  const coupling = Number(slider.value), result = posterior(0.01, 0.9, 0.05, coupling);
  const width = 400 * result.posterior;
  document.querySelector('#weight').textContent = format(coupling);
  document.querySelector('#spam').setAttribute('width', width);
  document.querySelector('#legitimate').setAttribute('x', width);
  document.querySelector('#legitimate').setAttribute('width', 400 - width);
  document.querySelector('#summary').textContent = `Entre correos con ambas alertas, spam: ${format(result.posterior * 100)} %.`;
  const spam = 1000000 * 0.01 * result.joint_spam;
  const legitimate = 1000000 * 0.99 * result.joint_legitimate;
  document.querySelector('#counts').textContent = `Esperados con ambas alertas: ${format(spam)} spam y ${format(legitimate)} legítimos.`;
}
slider.addEventListener('input', draw); draw();
