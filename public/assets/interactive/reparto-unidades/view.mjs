import { allocate } from './model.mjs';
const slider = document.querySelector('#total');
const result = document.querySelector('#result');
const recipients = ['A', 'B', 'C'].map(id => ({ id, weight: 1n }));
const render = () => {
  document.querySelector('#number').textContent = slider.value;
  const rows = allocate(BigInt(slider.value), recipients);
  result.textContent = rows.map(r => `${r.id}: ${r.units} unidades`).join('\n') + `\nSuma: ${rows.reduce((s, r) => s + r.units, 0n)} unidades.`;
};
slider.addEventListener('input', render);
render();
