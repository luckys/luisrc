const mode = document.querySelector('#mode');
const status = document.querySelector('#status');
const detail = document.querySelector('#detail');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No se pudieron leer los datos');
  const data = await response.json();
  function update() {
    if (mode.value === 'bad') {
      status.textContent = `Cambiar de 09:00 a 18:00 produce ${data.unrecorded_branch}.`;
      detail.textContent = 'El simulador esperaba ship_express y recibe ship_standard.';
    } else {
      status.textContent = `Decisión reproducida: ${data.recorded_decision}.`;
      detail.textContent = `Pasos: ${data.recorded_steps.join(' → ')}. Llamadas a actividades durante replay: ${data.replay_activity_calls}.`;
    }
  }
  mode.addEventListener('change', update);
  update();
} catch (error) { status.textContent = `No se puede cargar el visor: ${error.message}`; }
