import { createServer } from './server.mjs';
import { writeFile } from 'node:fs/promises';
const server = createServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/order`;
const cases = {
  independientes: { quantity: -1, unitPriceMinor: 'marcador-privado', discountMinor: -1 },
  dependiente: { quantity: 2, unitPriceMinor: 500, discountMinor: 1001 },
  valido: { quantity: 2, unitPriceMinor: 500, discountMinor: 100 },
};
try {
  const results = {};
  for (const [name, input] of Object.entries(cases)) {
    const response = await fetch(url, { method: 'POST', body: JSON.stringify(input) });
    results[name] = { status: response.status, body: await response.json() };
  }
  await writeFile(new URL('../../public/assets/interactive/validacion-acumulada/results.json', import.meta.url), JSON.stringify(results, null, 2) + '\n');
} finally { await new Promise(resolve => server.close(resolve)); }
