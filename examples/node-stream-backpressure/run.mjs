import { experiment } from './experiment.mjs';
console.log(JSON.stringify({ node: process.version, highWaterMark: 16384, chunkSize: 65536, writes: 40, ignoring: await experiment(false), respecting: await experiment(true) }, null, 2));
