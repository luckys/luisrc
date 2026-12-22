const step = document.querySelector('#step');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => { result.textContent = `Comprobación observada: ${data.result[step.value] ? 'sí' : 'no'}. Linux ${data.kernel}; Python ${data.python}.`; };
  step.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
