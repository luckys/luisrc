import { createInventory, reserve } from './service.mjs';
import { toProblem } from './problems.mjs';
const requestId = '00000000-0000-4000-8000-000000000001'; // marcador fijo, no ID real

export function trace() {
  const inventory = createInventory();
  const commands = [
    { sku: 'BOOK', quantity: 2, expectedVersion: 1 },
    { sku: 'BOOK', quantity: 2, expectedVersion: 1 },
    { sku: 'BOOK', quantity: 2, expectedVersion: 2 },
  ];
  return commands.map(command => {
    let status, output, problem;
    try { output = reserve(inventory, command); status = 200; }
    catch (error) { problem = toProblem(error, requestId); status = problem.status; }
    const { stock, version } = inventory.get('BOOK');
    return { command, status, ...(output ? { output } : { problem }), stock, version };
  });
}
export function unexpectedProblem() {
  return toProblem(new Error('secret-marker'), requestId);
}
