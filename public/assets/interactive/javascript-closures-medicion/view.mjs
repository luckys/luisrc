const stage = document.querySelector('#stage');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  data.observations.forEach((row, i) => { const option = document.createElement('option'); option.value = i; option.textContent = row.label; stage.append(option); });
  const render = () => { const r = data.observations[Number(stage.value)]; result.textContent = `${r.label}: ${r.heapMiB.toFixed(1)} MiB de heap usado. Node ${data.node}.`; };
  stage.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
