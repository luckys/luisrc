import { runScenario } from './experiment.mjs';
console.log(JSON.stringify({ unconditional: await runScenario(false), conditional: await runScenario(true) }, null, 2));
