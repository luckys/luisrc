import { freezeSelection, liveSelection, preview } from './selection.mjs';
const initial = [
  { id: 'a', status: 'pending' }, { id: 'b', status: 'pending' }, { id: 'c', status: 'delivered' },
];
const current = [
  { id: 'a', status: 'delivered' }, { id: 'b', status: 'pending' },
  { id: 'c', status: 'pending' }, { id: 'd', status: 'pending' },
];
const permissions = new Set(['a', 'b', 'c']);
const frozen = freezeSelection(initial, permissions, ['b']);
const live = liveSelection(['b']);
const advance = document.querySelector('#advance');
function show(rows, message) {
  document.querySelector('#step').textContent = message;
  const body = document.querySelector('#rows');
  body.replaceChildren();
  for (const row of rows) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row'; th.textContent = row.id.toUpperCase(); tr.append(th);
    for (const value of [row.status === 'pending' ? 'Pendiente' : 'Entregada', permissions.has(row.id) ? 'Sí' : 'No']) {
      const td = document.createElement('td'); td.textContent = value; tr.append(td);
    }
    body.append(tr);
  }
  for (const [id, label, selection] of [['frozen', 'Congelada', frozen], ['live', 'Filtro vivo', live]]) {
    const result = preview(selection, rows, permissions);
    document.getElementById(id).textContent = `${label}: ${result.eligible.length ? result.eligible.map(id => id.toUpperCase()).join(', ') : 'ninguna'}; omitidas: ${result.skipped}.`;
  }
}
advance.addEventListener('click', () => {
  show(current, 'A se entregó, C pasó a pendiente y apareció D sin permiso.');
  advance.disabled = true;
});
document.querySelector('#reset').addEventListener('click', () => {
  advance.disabled = false;
  show(initial, 'Estado inicial.');
});
show(initial, 'Estado inicial.');
