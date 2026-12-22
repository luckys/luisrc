const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = data.result;
    result.textContent = mode.value === 'pending'
      ? `cancel() devolvió ${r.pending_cancel}; el trabajo llegó a ejecutarse: ${r.pending_ran}. Python ${data.python}.`
      : `cancel() devolvió ${r.running_cancel}; el trabajo terminó después de liberarlo: ${r.running_finished}. Python ${data.python}.`;
  };
  mode.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
