const input = document.querySelector('#input');
const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = data.cases[input.value][mode.value];
    result.textContent = `Texto recibido: ${JSON.stringify(r.output)}. Resultado: ${r.error ?? 'sin error'}. Node ${data.node}.`;
  };
  input.addEventListener('change', render);
  mode.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
