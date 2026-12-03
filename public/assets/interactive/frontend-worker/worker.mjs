import { countPrimes } from './primes.mjs';
self.onmessage = ({ data }) => {
  try { self.postMessage({ count: countPrimes(data.limit) }); }
  catch { self.postMessage({ error: 'No se pudo completar el cálculo.' }); }
};
