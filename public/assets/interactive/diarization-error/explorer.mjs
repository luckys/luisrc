export const reference = [['A'], ['A'], ['B'], ['B'], ['A', 'B'], []];
export const initial = [['A'], [], ['A'], ['B'], ['A'], ['B']];
export const choices = [[], ['A'], ['B'], ['A', 'B']];

// Labels are already mapped and fixed for the entire example.
export function calculate(hypothesis, skipOverlap) {
  if (hypothesis.length !== reference.length) throw new Error('Invalid number of intervals');
  const result = {total: 0, missed: 0, falseAlarm: 0, confusion: 0};
  reference.forEach((ref, i) => {
    if (skipOverlap && ref.length > 1) return;
    const hyp = hypothesis[i];
    const common = ref.filter(label => hyp.includes(label)).length;
    result.total += ref.length;
    result.missed += Math.max(0, ref.length - hyp.length);
    result.falseAlarm += Math.max(0, hyp.length - ref.length);
    result.confusion += Math.min(ref.length, hyp.length) - common;
  });
  result.der = (result.missed + result.falseAlarm + result.confusion) / result.total;
  return result;
}
