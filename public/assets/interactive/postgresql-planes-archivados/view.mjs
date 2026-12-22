import { summarize } from './model.mjs';
const variant = document.querySelector('#variant');
const result = document.querySelector('#result');
try {
  const response = await fetch('./benchmark.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = summarize(data, variant.value);
    const child = r.childHit === null ? 'Sin nodo hijo.' : `El hijo informa ${r.childHit} bloques hit incluidos en el padre.`;
    result.textContent = `${r.node}: ${r.estimated} filas estimadas y ${r.actual} reales por loop; ${r.loops} loop. Padre: ${r.hit} bloques hit, ${r.read} read. ${child} Tiempo del plan guardado: ${r.savedPlanTime} ms; mediana de siete muestras: ${r.median} ms. PostgreSQL ${data.postgres}.`;
  };
  variant.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar o validar los resultados.'; }
