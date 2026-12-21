import { run } from './experiment.mjs';
const cases = {};
for (const input of ['complete', 'truncated', 'invalid']) {
  cases[input] = {};
  for (const mode of ['replace', 'fatal']) cases[input][mode] = await run(input, mode);
}
console.log(JSON.stringify({ node: process.version, cases }, null, 2));
