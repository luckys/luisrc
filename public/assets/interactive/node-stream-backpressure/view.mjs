const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
const bar = document.querySelector('#bar');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No se pudieron cargar los datos');
  const data = await response.json();
  const render = () => {
    const value = data[mode.value];
    bar.style.width = `${100 * value.peak / data.ignoring.peak}%`;
    result.textContent = `Pico de writableLength: ${value.peak.toLocaleString('es-ES')} bytes; umbral: ${data.highWaterMark.toLocaleString('es-ES')} bytes; señales: ${value.signals}. Node ${data.node}.`;
  };
  mode.addEventListener('change', render);
  render();
} catch {
  result.textContent = 'No se pudieron cargar los resultados.';
}
