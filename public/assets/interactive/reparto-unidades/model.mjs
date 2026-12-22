// Política didáctica: resto mayor; empates según el orden de entrada.
export function allocate(total, recipients) {
  if (typeof total !== 'bigint' || total < 0n || !Array.isArray(recipients) || recipients.length === 0) throw new TypeError('Importe o destinatarios inválidos');
  const ids = new Set();
  for (const r of recipients) {
    if (typeof r.id !== 'string' || !r.id || ids.has(r.id) || typeof r.weight !== 'bigint' || r.weight < 0n) throw new TypeError('Destinatario o peso inválido');
    ids.add(r.id);
  }
  const denominator = recipients.reduce((sum, r) => sum + r.weight, 0n);
  if (denominator === 0n) throw new TypeError('La suma de pesos debe ser positiva');
  const rows = recipients.map((r, index) => {
    const numerator = total * r.weight;
    return { id: r.id, index, units: numerator / denominator, remainder: numerator % denominator };
  });
  const remaining = total - rows.reduce((sum, r) => sum + r.units, 0n);
  const order = [...rows].sort((a, b) => a.remainder === b.remainder ? a.index - b.index : (a.remainder > b.remainder ? -1 : 1));
  for (let i = 0; BigInt(i) < remaining; i++) order[i].units++;
  return rows.map(({ id, units }) => ({ id, units }));
}
