const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => { result.textContent = `${JSON.stringify(data.results[mode.value], null, 2)}\n\n${data.typescript}; Node ${data.node}`; };
  mode.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
