import { selectFeature } from './model.mjs';
const select = document.querySelector('#decision');
const status = document.querySelector('#status');
const clock = minute => `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
try {
  const response = await fetch('./cases.json');
  if (!response.ok) throw new Error('No se pudo leer el conjunto de datos');
  const data = await response.json();
  for (const decision of data.decisions) {
    const option = document.createElement('option');
    option.value = decision.id;
    option.textContent = `${decision.id}: entidad ${decision.entity} a las ${clock(decision.decision_min)} UTC`;
    select.append(option);
  }
  const table = document.querySelector('#features');
  for (const feature of data.features) {
    const tr = document.createElement('tr');
    for (const value of [feature.id, feature.entity, clock(feature.event_min), clock(feature.available_min), feature.value]) {
      const cell = document.createElement('td'); cell.textContent = value; tr.append(cell);
    }
    table.append(tr);
  }
  const show = feature => feature ? `ID ${feature.id}, valor ${feature.value}` : 'sin dato elegible';
  function update() {
    const decision = data.decisions.find(item => item.id === select.value);
    status.textContent = `Decisión ${decision.id}: entidad ${decision.entity}, ${clock(decision.decision_min)} UTC.`;
    document.querySelector('#event').textContent = `Solo fecha del evento: ${show(selectFeature(data, decision, false))}.`;
    document.querySelector('#available').textContent = `Evento y disponibilidad: ${show(selectFeature(data, decision, true))}.`;
  }
  select.addEventListener('change', update);
  update();
} catch (error) { status.textContent = `No se puede cargar la simulación: ${error.message}`; }
