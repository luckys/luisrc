export function percentile(values, p) {
  if (!Array.isArray(values) || !values.length || !Number.isFinite(p) || p <= 0 || p > 1 || values.some(v => !Number.isFinite(v) || v < 0)) throw new RangeError('invalid percentile input');
  const sorted = [...values].sort((a,b) => a-b);
  return sorted[Math.ceil(sorted.length * p) - 1];
}
export function summarize(stage, threshold) {
  if (!stage || !Array.isArray(stage.samples) || !Number.isFinite(threshold) || threshold < 0 || !Number.isFinite(stage.elapsed_ms) || stage.elapsed_ms <= 0) throw new RangeError('invalid stage');
  const allowed = new Set(['created','replayed','conflict','error']);
  for (const sample of stage.samples) if (!allowed.has(sample.outcome) || !Number.isFinite(sample.ms) || sample.ms < 0) throw new RangeError('invalid sample');
  const successes = stage.samples.filter(s => s.outcome === 'created').map(s => s.ms).sort((a,b) => a-b);
  return { successes, total:stage.samples.length, other:stage.samples.length-successes.length,
    p50:successes.length?percentile(successes,0.5):null, p95:successes.length?percentile(successes,0.95):null,
    below:successes.filter(ms=>ms<=threshold).length, throughput:stage.samples.length/stage.elapsed_ms*1000 };
}
export function selectStage(data, concurrency, repetition) {
  if (!data || data.schema_version !== 1 || !Array.isArray(data.stages)) throw new RangeError('invalid capture');
  const matches = data.stages.filter(stage => stage.concurrency === concurrency && stage.repetition === repetition);
  if (matches.length !== 1) throw new RangeError('missing or duplicate stage');
  return matches[0];
}
export function sharedScale(data) {
  if (!data || data.schema_version !== 1 || !Array.isArray(data.stages) || !data.stages.length) throw new RangeError('invalid capture');
  const successful=data.stages.flatMap(stage => summarize(stage,0).successes);
  if (!successful.length) throw new RangeError('no successful samples');
  return Math.max(10, Math.ceil(Math.max(...successful)/10)*10);
}
