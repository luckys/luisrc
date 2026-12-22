export function summarize(data, variant) {
  const entry = data[variant];
  const root = entry.plan.Plan;
  const sorted = [...entry.times_ms].sort((a, b) => a - b);
  if (sorted.length !== 7 || sorted[3] !== entry.median_ms) throw new Error('Las muestras no corresponden a la mediana');
  return {
    node: root['Node Type'], estimated: root['Plan Rows'], actual: root['Actual Rows'],
    loops: root['Actual Loops'], hit: root['Shared Hit Blocks'], read: root['Shared Read Blocks'],
    median: sorted[3], savedPlanTime: entry.plan['Execution Time'],
    childHit: root.Plans?.[0]?.['Shared Hit Blocks'] ?? null,
  };
}
