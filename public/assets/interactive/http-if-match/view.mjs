const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('missing data');
  const data = await response.json();
  const render = () => {
    document.querySelector('#explanation').textContent = mode.value === 'conditional'
      ? 'El segundo PUT recibe 412. El cliente relee y combina sus cambios antes del tercer PUT.'
      : 'Ambos PUT reciben 200, pero el segundo repone la etiqueta antigua.';
    result.textContent = JSON.stringify(data[mode.value], null, 2);
  };
  mode.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar las trazas archivadas.'; }
