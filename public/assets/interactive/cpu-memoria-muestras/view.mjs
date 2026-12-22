import { summarize } from './model.mjs';
const select = document.querySelector('#sample');
const output = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const summary = summarize(await response.json());
  summary.samples.forEach((_, i) => { const option = document.createElement('option'); option.value = i; option.textContent = `Muestra ${i + 1}`; select.append(option); });
  const render = () => {
    const s = summary.samples[Number(select.value)];
    output.textContent = `Buffer: ${s.memory_ms.toFixed(2)} ms; leer y procesar fichero: ${s.file_ms.toFixed(2)} ms. Medianas respectivas: ${summary.memoryMedian.toFixed(2)} y ${summary.fileMedian.toFixed(2)} ms. Checksum igual: ${s.memory_sum === s.file_sum ? 'sí' : 'no'}.`;
  };
  select.addEventListener('change', render);
  render();
} catch { output.textContent = 'No se pudieron cargar o validar los datos.'; }
