// Hypothetical weighted accuracy for a mixture of 110 cases, with fixed slice rates.
export function accuracy(clearCount) {
  if (!Number.isInteger(clearCount) || clearCount < 0 || clearCount > 110) throw new RangeError('count must be an integer from 0 to 110');
  return (clearCount * .9 + (110 - clearCount) * .2) / 110;
}
