export function countPrimes(limit) {
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 200000) {
    throw new RangeError('El límite debe ser un entero entre 0 y 200000.');
  }
  let count = 0;
  for (let candidate = 2; candidate <= limit; candidate++) {
    let prime = true;
    for (let divisor = 2; divisor * divisor <= candidate; divisor++) {
      if (candidate % divisor === 0) { prime = false; break; }
    }
    if (prime) count++;
  }
  return count;
}
