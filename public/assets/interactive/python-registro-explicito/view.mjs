const stage = document.querySelector('#stage');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = data.result;
    const texts = {
      invalid: `Entradas tras rechazar la configuración: ${r.after_invalid}.`,
      retry: `Entradas después de repetir: ${r.after_retry}; se devolvió el mismo objeto: ${r.same_object}.`,
      conflict: `Conflicto rechazado: ${r.conflict_rejected}; timeout conservado: ${r.stored_timeout}.`,
    };
    result.textContent = `${texts[stage.value]} Python ${data.python}.`;
  };
  stage.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
