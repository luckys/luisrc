const select = document.querySelector('#size');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('missing data');
  const data = await response.json();
  const render = () => {
    const row = data[select.value];
    const missing = row.all_ids.filter(id => !row.wrong_ids.includes(id));
    document.querySelector('#explanation').textContent = missing.length
      ? `La comparación de tuplas omitió los IDs: ${missing.join(', ')}.`
      : 'En este tamaño la comparación de tuplas no omitió ningún ID de este conjunto; revisa también el orden y otros casos.';
    result.textContent = JSON.stringify({ orden_completo: row.all_ids, paginas_correctas: row.pages, paginas_tupla: row.wrong_pages }, null, 2);
  };
  select.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados archivados.'; }
