const mode = document.querySelector('#mode');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = data[mode.value];
    const messages = {
      shared: `El segundo ve ${JSON.stringify(r.second)}; el array es compartido: ${r.sameArray ? 'sí' : 'no'}.`,
      shadow: `Primero: ${JSON.stringify(r.first)}; segundo: ${JSON.stringify(r.second)}. El primero tiene propiedad propia: ${r.ownAfter ? 'sí' : 'no'}.`,
      separate: `Primero: ${JSON.stringify(r.first)}; segundo: ${JSON.stringify(r.second)}. Método compartido: ${r.sameMethod ? 'sí' : 'no'}.`,
      accessor: `Setter invocado ${r.calls} vez; receptor es la instancia: ${r.receiverIsInstance ? 'sí' : 'no'}; propiedad propia: ${r.ownLines ? 'sí' : 'no'}.`,
      readonly: `La asignación lanzó TypeError: ${r.throws ? 'sí' : 'no'}; valor heredado: ${r.value}; propiedad propia: ${r.ownLines ? 'sí' : 'no'}.`,
    };
    result.textContent = `${messages[mode.value]} Node ${data.node}.`;
  };
  mode.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
