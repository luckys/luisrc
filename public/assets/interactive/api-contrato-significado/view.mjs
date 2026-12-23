import { assess, cases } from './model.mjs';
const scenario = document.querySelector('#scenario');
const policy = document.querySelector('#policy');
const render = () => {
  const result = assess(scenario.value, policy.value === 'strict');
  document.querySelector('#result').textContent = JSON.stringify(cases[scenario.value], null, 2);
  document.querySelector('#explanation').textContent = `Estructura ${result.fieldsAccepted ? 'aceptada' : 'rechazada'}. Si se interpreta el importe: productor ${result.producerCents} céntimos; consumidor ${result.consumerCents} céntimos. ${result.sameMeaning ? 'Las unidades coinciden.' : 'Las unidades no coinciden.'}`;
};
scenario.addEventListener('change', render);
policy.addEventListener('change', render);
render();
