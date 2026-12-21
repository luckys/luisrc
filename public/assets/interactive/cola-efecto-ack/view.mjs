const mode = document.querySelector('#mode');
const phase = document.querySelector('#phase');
const status = document.querySelector('#status');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No se pudieron leer los resultados');
  const rows = await response.json();
  function update() {
    const row = rows.find(item => item.mode === mode.value);
    const result = row?.[phase.value];
    if (!result) throw new Error('Escenario no disponible');
    status.textContent = phase.value === 'after_crash' ? 'Estado tras terminar el worker' : 'Estado después del reintento';
    document.querySelector('#values').textContent = `Total: ${result.total}; cola: ${result.state}; entradas de Inbox: ${result.inbox_count}.`;
  }
  mode.addEventListener('change', update);
  phase.addEventListener('change', update);
  update();
} catch (error) { status.textContent = `No se puede cargar el visor: ${error.message}`; }
