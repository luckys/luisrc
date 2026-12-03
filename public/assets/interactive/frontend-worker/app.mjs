const form = document.querySelector('#form');
const limit = document.querySelector('#limit');
const cancel = document.querySelector('#cancel');
const status = document.querySelector('#status');
let active = null;

function stop() {
  if (active) active.terminate();
  active = null;
  cancel.disabled = true;
}

form.addEventListener('submit', event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const value = Number(limit.value);
  stop();
  try {
    const worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
    active = worker;
    cancel.disabled = false;
    status.textContent = 'Calculando…';
    worker.onmessage = ({ data }) => {
      if (active !== worker) return;
      status.textContent = data.error || `Hay ${data.count} números primos hasta ${value}.`;
      stop();
    };
    worker.onerror = event => {
      if (active !== worker) return;
      event.preventDefault();
      status.textContent = 'No se pudo iniciar o ejecutar el worker.';
      stop();
    };
    worker.postMessage({ limit: value });
  } catch {
    stop();
    status.textContent = 'No se pudo iniciar o ejecutar el worker.';
  }
});
cancel.addEventListener('click', () => {
  if (!active) return;
  stop();
  status.textContent = 'Cálculo cancelado.';
});
