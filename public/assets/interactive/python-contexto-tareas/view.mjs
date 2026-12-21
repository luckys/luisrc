const selector = document.querySelector('#scenario');
const status = document.querySelector('#status');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No se pudieron leer los datos');
  const data = await response.json();
  function update() {
    if (!Object.hasOwn(data, selector.value)) throw new Error('Caso desconocido');
    status.textContent = selector.selectedOptions[0].textContent;
    document.querySelector('#result').textContent = JSON.stringify(data[selector.value], null, 2);
  }
  selector.addEventListener('change', update);
  update();
} catch (error) { status.textContent = `No se puede cargar el visor: ${error.message}`; }
