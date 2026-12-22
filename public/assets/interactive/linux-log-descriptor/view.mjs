const phase = document.querySelector('#phase');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const r = data.result;
  const render = () => {
    const messages = {
      renamed: `Descriptor original: ${JSON.stringify(r.old_after_rotation)}. Archivo nuevo visible: ${JSON.stringify(r.new_before_reopen)}.`,
      deleted: `Archivo original sin nombres: ${r.deleted_links === 0 ? 'sí' : 'no'}; aún abierto: ${r.deleted_open ? 'sí' : 'no'}. Contenido: ${JSON.stringify(r.deleted_content)}.`,
      reopened: `Archivo nuevo después de reabrir: ${JSON.stringify(r.visible_content)}. Identidad distinta: ${r.different_new_identity ? 'sí' : 'no'}.`,
    };
    result.textContent = `${messages[phase.value]}\nLinux ${data.kernel}; Python ${data.python}.`;
  };
  phase.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
