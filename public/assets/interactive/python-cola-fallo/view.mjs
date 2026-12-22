const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = data.result[mode.value];
    const producer = mode.value === 'gather' ? `Productor pendiente antes de limpiar: ${r.producer_pending}.` : `Productor cancelado al salir: ${r.producer_cancelled}.`;
    result.textContent = `Consumidor falló: ${r.worker_failed}. ${producer} Elementos aún en cola: ${r.queued}. Limpieza del productor ejecutada: ${r.producer_cleaned}. Python ${data.python}.`;
  };
  mode.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
