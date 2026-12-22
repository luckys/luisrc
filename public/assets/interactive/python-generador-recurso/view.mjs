const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = data.result;
    const values = {
      unstarted: `Archivos abiertos: ${r.unstarted.opened}.`,
      break_retained: `Cerrado tras break: ${r.break_retained.closed_before}; cerrado tras close: ${r.break_retained.closed_after}.`,
      exhausted: `Valores: ${r.exhausted.values.join(', ')}; archivo cerrado: ${r.exhausted.closed}.`,
      invalid: `Error: ${r.invalid.error}; archivo cerrado: ${r.invalid.closed}.`,
      closing: `Cerrado dentro de closing: ${r.closing.closed_inside}; al salir: ${r.closing.closed_after}.`,
    };
    result.textContent = `${values[mode.value]} ${data.implementation} ${data.python}.`;
  };
  mode.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
