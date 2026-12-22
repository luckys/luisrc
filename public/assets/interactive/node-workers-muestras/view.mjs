const sample = document.querySelector('#sample');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = data.samples[Number(sample.value)];
    result.textContent = `Hilo principal: ping ${r.main.elapsedMs} ms; ${r.main.iterations.toLocaleString('es-ES')} iteraciones.\nWorker nuevo: ping ${r.worker.elapsedMs} ms; ${r.worker.iterations.toLocaleString('es-ES')} iteraciones.\nNode ${data.node}, Linux ${data.kernel}.`;
  };
  sample.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
