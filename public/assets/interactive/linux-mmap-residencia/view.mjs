const phase = document.querySelector('#phase');
const result = document.querySelector('#result');
const bar = document.querySelector('#bar');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = data[phase.value];
    bar.style.width = `${100 * r.Rss / r.Size}%`;
    result.textContent = `Área virtual: ${r.Size} KiB; RSS: ${r.Rss} KiB; PSS: ${r.Pss} KiB; Private_Dirty: ${r.Private_Dirty} KiB. Linux ${data.kernel}; Python ${data.python}.`;
  };
  phase.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
