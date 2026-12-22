import { selectTrace } from './model.mjs';
const group = document.querySelector('#group');
const list = document.querySelector('#events');
const status = document.querySelector('#status');
try {
  const response = await fetch('./browser.json');
  if (!response.ok) throw new Error('No hay datos');
  const trace = await response.json();
  const render = () => {
    list.replaceChildren();
    for (const event of selectTrace(trace, group.value)) {
      const item = document.createElement('li');
      item.textContent = `${event.name}: ${event.time.toFixed(1)} ms`;
      list.append(item);
    }
    status.textContent = `Chromium ${trace.browser}. La tarea larga archivada duró ${trace.longTasks[0].duration} ms.`;
  };
  group.addEventListener('change', render);
  render();
} catch { status.textContent = 'No se pudieron cargar o validar los datos.'; }
