const selector = document.querySelector('#aspect');
const status = document.querySelector('#status');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No se pudieron leer los datos');
  const data = await response.json();
  const views = {
    counters: { mismaURLMismoNamespace: data.aAgainSameNamespace, dosURLsDistintas: data.aAndBDifferentNamespace, contadores: data.counters },
    classes: { instanciaDeClaseA: data.ticketInstanceOfA, instanciaDeClaseB: data.ticketInstanceOfB },
    dependency: { mismoRegistro: data.sameRegistry, inicializaciones: data.registrations },
  };
  function update() {
    if (!Object.hasOwn(views, selector.value)) throw new Error('Caso desconocido');
    status.textContent = `Captura local con Node ${data.node}: ${selector.selectedOptions[0].textContent}.`;
    document.querySelector('#result').textContent = JSON.stringify(views[selector.value], null, 2);
  }
  selector.addEventListener('change', update);
  update();
} catch (error) { status.textContent = `No se puede cargar el visor: ${error.message}`; }
