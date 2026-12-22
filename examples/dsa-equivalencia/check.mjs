import { strict as assert } from 'node:assert';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const lab = process.argv[2];
if (!lab) throw new Error('Uso: node check.mjs RUTA_AL_PAQUETE_DATA_STRUCTURES_ALGORITHMS');
const base = resolve(lab);
const { workload } = await import(pathToFileURL(join(base, 'model.mjs')).href);
const { linearSearch, buildIndex } = await import(pathToFileURL(join(base, 'algorithms.ts')).href);
const cases = [];
for (const n of [1000, 5000, 20000]) {
  for (const pattern of ['first', 'last', 'miss', 'mixed']) {
    const { rows, queries } = workload(n, 200, pattern);
    const index = buildIndex(rows);
    for (const id of queries) {
      assert.equal(linearSearch(rows, id), index.get(id), `Diferencia en n=${n}, patrón=${pattern}, id=${id}`);
    }
    cases.push({ n, pattern, queries: queries.length });
  }
}
console.log(JSON.stringify({ node: process.version, compared: cases.reduce((sum, item) => sum + item.queries, 0), cases }, null, 2));
