import { acceptsRequest, interpretResponse } from './model.mjs';
const status = document.querySelector('#status');
const server = document.querySelector('#server');
const client = document.querySelector('#client');
function render() {
  const interpreted = interpretResponse(client.value, status.value);
  document.querySelector('#result').textContent = JSON.stringify({
    filtro_aceptado: acceptsRequest(server.value, status.value),
    respuesta_interpretada: interpreted,
  }, null, 2);
}
for (const select of [status, server, client]) select.addEventListener('change', render);
render();
