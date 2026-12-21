const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = data[mode.value];
    result.textContent = `Estado original: ${r.source}. Segundo suscriptor: ${r.second}. Instantánea conservada por el primero: ${r.history}. La mutación lanzó TypeError: ${r.firstError ? 'sí' : 'no'}. Node ${data.node}.`;
  };
  mode.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
