import { cases } from './model.mjs';
const select = document.querySelector('#case');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const entries = cases(data);
  const render = () => { const r = entries[Number(select.value)]; result.textContent = `Confianza: ${r.trust}. Nombre esperado: ${r.name}. Resultado: ${r.outcome}. Node ${data.environment.node}.`; };
  select.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar o validar los datos.'; }
