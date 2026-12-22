import { counts } from './model.mjs';
const input = document.querySelector('#count');
const output = document.querySelector('#result');
const render = () => {
  document.querySelector('#number').textContent = input.value;
  const r = counts(Number(input.value));
  output.textContent = `Comprobaciones individuales: ${r.individualChecks.toLocaleString('es-ES')}\nLíneas candidatas comprobadas: ${r.candidateEntriesChecked.toLocaleString('es-ES')}\nLíneas candidatas sumadas: ${r.candidateEntriesSummed.toLocaleString('es-ES')}\nLíneas anteriores copiadas: ${r.priorEntriesCopied.toLocaleString('es-ES')}`;
};
input.addEventListener('input', render);
render();
