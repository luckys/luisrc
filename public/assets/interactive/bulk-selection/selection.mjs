// Simulación local de una política: solo entregas pendientes son elegibles.
export function freezeSelection(rows, allowedIds, excludedIds) {
  const excluded = new Set(excludedIds);
  return {
    kind: 'frozen',
    ids: rows.filter(row => row.status === 'pending' && allowedIds.has(row.id) && !excluded.has(row.id))
      .map(row => row.id),
  };
}

export function liveSelection(excludedIds) {
  return { kind: 'live', excluded: [...excludedIds] };
}

export function preview(selection, currentRows, allowedIds) {
  const byId = new Map(currentRows.map(row => [row.id, row]));
  const excluded = new Set(selection.kind === 'live' ? selection.excluded : []);
  const candidates = selection.kind === 'frozen'
    ? selection.ids
    : currentRows.filter(row => row.status === 'pending' && !excluded.has(row.id)).map(row => row.id);
  const eligible = [];
  let skipped = 0;
  for (const id of candidates) {
    const row = byId.get(id);
    if (!row || !allowedIds.has(id) || row.status !== 'pending') skipped++;
    else eligible.push(id);
  }
  return { eligible, skipped };
}
