import { delta } from './model.mjs';
const metric = document.querySelector('#metric');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const key = metric.value;
    result.textContent = `Antes: ${data.process.before[key].toLocaleString('es-ES')} bytes; después: ${data.process.after[key].toLocaleString('es-ES')} bytes; diferencia: ${delta(data, key).toLocaleString('es-ES')} bytes. ${data.environment.node}.`;
  };
  metric.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar o validar los datos.'; }
