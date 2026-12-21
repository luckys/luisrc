import { registrations } from './registry.mjs';

const variant = new URL(import.meta.url).searchParams.get('variant');
registrations.push(variant);
let count = 0;
export const registry = registrations;
export class Ticket {}
export function add() { count++; }
export function read() { return count; }
