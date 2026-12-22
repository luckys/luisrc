const phase = document.querySelector('#phase');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const r = await response.json();
  const render = () => {
    const messages = {
      branches: `Las dos ramas pasaron la comprobación por separado: ${r.branches_valid ? 'sí' : 'no'}.`,
      merged: `Merge sin conflicto textual: ${r.merge_clean ? 'sí' : 'no'}; mínimo ${r.merged_min}, máximo ${r.merged_max}; regla válida: ${r.merged_valid ? 'sí' : 'no'}.`,
      repaired: `Mínimo ${r.merged_min}, máximo ${r.repaired_max}; regla válida: ${r.repaired_valid ? 'sí' : 'no'}.`,
    };
    result.textContent = messages[phase.value];
  };
  phase.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
