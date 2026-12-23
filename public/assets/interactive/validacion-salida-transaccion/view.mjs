const descriptions = {
  validate_after_commit: 'El fallo de salida ocurre cuando el stock ya se confirmó.',
  validate_before_commit: 'La validación falla durante la transacción y se revierte la escritura.',
  lost_response: 'La validación pasa y el commit termina, pero simulamos que no llega la respuesta.',
  success: 'La reserva se confirma y el resultado simula una respuesta correcta.',
};
const select = document.querySelector('#case');
const output = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('missing data');
  const results = await response.json();
  const render = () => {
    document.querySelector('#explanation').textContent = descriptions[select.value];
    output.textContent = JSON.stringify(results[select.value], null, 2);
  };
  select.addEventListener('change', render);
  render();
} catch { output.textContent = 'No se pudieron cargar los resultados archivados.'; }
