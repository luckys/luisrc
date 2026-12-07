import { snapshot } from './model.mjs';

const form = document.querySelector('#controls');
const error = document.querySelector('#error');
const output = document.querySelector('#output');
const put = (id, value) => { document.querySelector(`#${id}`).textContent = String(value); };

function render() {
  if (!form.checkValidity()) {
    error.textContent = 'Introduce números enteros dentro de los límites indicados.';
    output.hidden = true;
    return;
  }
  const result = snapshot(Number(form.total.value), Number(form.workers.value), Number(form.capacity.value));
  error.textContent = '';
  output.hidden = false;
  put('sem-tasks', result.semaphore.tasks);
  put('sem-active', result.semaphore.active);
  put('sem-waiting', result.semaphore.waiting);
  put('queue-tasks', result.queue.tasks);
  put('queue-active', result.queue.active);
  put('queue-queued', result.queue.queued);
  put('queue-held', result.queue.held);
  put('queue-remaining', result.queue.remaining);
  put('status', result.queue.producerWaiting ? 'El productor espera espacio en la cola.' : 'No queda un elemento de datos esperando espacio; las señales de cierre no se modelan.');
}
form.addEventListener('submit', event => { event.preventDefault(); render(); });
form.addEventListener('input', render);
render();
