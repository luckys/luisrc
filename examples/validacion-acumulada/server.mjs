import http from 'node:http';
import { validateOrder } from './validation.mjs';

const MAX_BYTES = 4096;
const titles = { 400: 'Bad Request', 404: 'Not Found', 413: 'Content Too Large', 500: 'Internal Server Error' };
function problem(response, status, errors) {
  const body = { type: 'about:blank', title: titles[status], status };
  if (errors) body.errors = errors;
  response.writeHead(status, { 'content-type': 'application/problem+json' });
  response.end(JSON.stringify(body));
}

export function createServer(validate = validateOrder) {
  return http.createServer(async (request, response) => {
    try {
      if (request.method !== 'POST' || request.url !== '/order') {
        problem(response, 404);
        return;
      }
      let size = 0;
      const chunks = [];
      for await (const chunk of request) {
        size += chunk.length;
        if (size <= MAX_BYTES) chunks.push(chunk);
      }
      if (size > MAX_BYTES) { problem(response, 413); return; }
      let input;
      try { input = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch { problem(response, 400, [{ code: 'invalid_json' }]); return; }
      const result = validate(input);
      if (!result.ok) { problem(response, 400, result.issues); return; }
      const { quantity, unitPriceMinor, discountMinor } = result.value;
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ totalMinor: quantity * unitPriceMinor - discountMinor }));
    } catch {
      if (!response.headersSent && !response.destroyed) problem(response, 500);
      else response.destroy();
    }
  });
}
