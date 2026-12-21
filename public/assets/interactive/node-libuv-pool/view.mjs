const selector = document.querySelector('#scenario');
const status = document.querySelector('#status');
const values = document.querySelector('#values');
const bar = document.querySelector('#bar');
try {
  const response = await fetch('./results.jsonl');
  if (!response.ok) throw new Error('No se pudieron leer las muestras');
  const rows = (await response.text()).trim().split('\n').map(JSON.parse);
  function update() {
    const [pool, jobs] = selector.value.split(',');
    const group = rows.filter(row => row.poolSize === pool && row.jobs === Number(jobs));
    if (group.length !== 3) throw new Error('Faltan muestras');
    const median = key => group.map(row => row[key]).sort((a, b) => a - b)[1];
    const stat = median('statMs');
    status.textContent = `Medianas de ${group.length} muestras`;
    values.textContent = `stat: ${stat.toFixed(2)} ms; timer: ${median('timerMs').toFixed(2)} ms; finalización total: ${median('elapsedMs').toFixed(2)} ms.`;
    bar.value = Math.min(stat, Number(bar.max));
    bar.setAttribute('aria-label', `Mediana de stat: ${stat.toFixed(2)} milisegundos`);
  }
  selector.addEventListener('change', update);
  update();
} catch (error) { status.textContent = `No se puede mostrar el experimento: ${error.message}`; }
