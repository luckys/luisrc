const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const labels = mode.value === 'bad' ? ['es inicial', 'en con copia fresca'] : ['es inicial', 'en inicial', 'es revalidada', 'en revalidada'];
    result.textContent = data.result[mode.value].map((r, i) => `${labels[i]} → ${r.body} · ${r.source} · HTTP del origen: ${r.status ?? 'sin petición'}`).join('\n');
  };
  mode.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
