import { validate } from './validation.mjs';

const form = document.querySelector('#order-form');
const summary = document.querySelector('#summary');
const title = document.querySelector('#summary-title');
const list = document.querySelector('#error-list');
const status = document.querySelector('#status');
const fields = ['name', 'email'];

// La demo solo permite enviar cuando el handler está listo; no dispone de backend.
form.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const errors = validate(data);
  status.textContent = '';
  list.replaceChildren();
  for (const id of fields) {
    const input = document.getElementById(id);
    const message = document.getElementById(`${id}-error`);
    const error = errors[id];
    message.textContent = error || '';
    message.hidden = !error;
    input.setAttribute('aria-describedby', `${id}-help${error ? ` ${id}-error` : ''}`);
    if (error) {
      input.setAttribute('aria-invalid', 'true');
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = `#${id}`;
      link.textContent = error;
      item.append(link);
      list.append(item);
    } else {
      input.removeAttribute('aria-invalid');
    }
  }
  summary.hidden = !Object.keys(errors).length;
  if (!summary.hidden) title.focus();
  else status.textContent = 'Datos correctos para el ejemplo. No se ha enviado ningún pedido.';
});
form.noValidate = true;
form.querySelector('button').disabled = false;
