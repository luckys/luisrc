import { experiment } from './experiment.mjs';
console.log(JSON.stringify({ node: process.version, ...experiment() }, null, 2));
