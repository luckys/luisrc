const selector = document.querySelector('#owner');
const status = document.querySelector('#status');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No se pudieron leer los datos');
  const data = await response.json();
  function update() {
    const row = data.scenarios.find(item => item.extra_owner === (selector.value === 'true'));
    if (!row) throw new Error('Escenario desconocido');
    for (const [id, value] of [['suspended', row.suspended.alive], ['closed', row.after_close.alive], ['released', row.after_generator_release.alive], ['owner-released', row.after_owner_release.alive]]) {
      document.querySelector(`#${id}`).textContent = value ? 'Sí' : 'No';
    }
    status.textContent = `Ejecución archivada: ${data.implementation} ${data.python}.`;
  }
  selector.addEventListener('change', update);
  update();
} catch (error) { status.textContent = `No se puede cargar el visor: ${error.message}`; }
