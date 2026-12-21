const selector = document.querySelector('#scenario');
const status = document.querySelector('#status');
const tbody = document.querySelector('#rows');
const truth = value => value === null ? 'UNKNOWN' : value === 1 ? 'TRUE' : 'FALSE';
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No se pudo leer el resultado');
  const data = await response.json();
  function update() {
    const rows = data.scenarios[selector.value];
    if (!Array.isArray(rows)) throw new Error('Escenario desconocido');
    tbody.replaceChildren();
    for (const row of rows) {
      const tr = document.createElement('tr');
      for (const value of [row.name, row.customer_key === null ? 'NULL' : row.customer_key,
        truth(row.not_in), truth(row.not_exists), truth(row.filtered_not_in), truth(row.known_key_not_exists)]) {
        const cell = document.createElement('td'); cell.textContent = value; tr.append(cell);
      }
      tbody.append(tr);
    }
    status.textContent = `Resultados guardados con SQLite ${data.sqlite_version}; ${rows.length} candidatos.`;
  }
  selector.addEventListener('change', update);
  update();
} catch (error) { status.textContent = `No se puede cargar el visor: ${error.message}`; }
