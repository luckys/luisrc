const descriptions = {
  independientes: 'Cantidad fuera de rango, precio no entero y descuento fuera de rango. El valor recibido no se devuelve.',
  dependiente: 'Los tres campos son válidos por separado, pero el descuento supera el subtotal.',
  valido: 'El total se calcula en unidades menores, sin persistir el pedido.',
};
const select = document.querySelector('#case');
const output = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No se pudieron cargar las respuestas');
  const cases = await response.json();
  const render = () => {
    document.querySelector('#description').textContent = descriptions[select.value];
    output.textContent = JSON.stringify(cases[select.value], null, 2);
  };
  select.addEventListener('change', render);
  render();
} catch { output.textContent = 'No se pudieron cargar las respuestas archivadas.'; }
