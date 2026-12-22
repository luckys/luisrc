export function delta(data, key) {
  const before = data.process.before[key], after = data.process.after[key];
  if (!Number.isFinite(before) || !Number.isFinite(after)) throw new TypeError('Métrica no disponible');
  return after - before;
}
