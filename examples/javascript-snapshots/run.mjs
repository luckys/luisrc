import { simulate } from './snapshot.mjs';
console.log(JSON.stringify({ node: process.version, shallow: simulate('shallow'), separate: simulate('separate'), deep: simulate('deep') }, null, 2));
