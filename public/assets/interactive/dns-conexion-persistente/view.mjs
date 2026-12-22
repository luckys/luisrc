const phase = document.querySelector('#phase');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const i = Number(phase.value);
    result.textContent = `Servidor que respondió: ${data.result.responses[i]}. Cabecera Host: ${data.result.hosts[i]}. La primera y la segunda petición usaron el mismo socket local: ${data.result.same_socket_first_two ? 'sí' : 'no'}. Python ${data.python}.`;
  };
  phase.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
