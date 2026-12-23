const text = [
  'La reserva funciona y el stock pasa de tres a uno.',
  'La versión esperada es antigua. El estado interno no cambia; conviene releer antes de decidir.',
  'La versión coincide, pero solo queda una unidad. Cambiar la versión no crea stock.',
];
const select = document.querySelector('#step');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('missing data');
  const steps = await response.json();
  const render = () => {
    const index = Number(select.value);
    document.querySelector('#explanation').textContent = text[index];
    result.textContent = JSON.stringify(steps[index], null, 2);
  };
  select.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudo cargar la traza archivada.'; }
