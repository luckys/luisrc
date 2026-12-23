import http from 'node:http';

// Servidor local para un solo recurso y un subconjunto deliberado de HTTP.
function serverForExperiment() {
  let order = { label: 'Original', amountMinor: 1000 };
  let version = 1;
  const tag = () => `"v${version}"`;
  return http.createServer(async (req, res) => {
    if (req.url !== '/order') { res.writeHead(404).end(); return; }
    if (req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/json', etag: tag() });
      res.end(JSON.stringify(order));
      return;
    }
    if (req.method !== 'PUT') { res.writeHead(405, { allow: 'GET, PUT' }).end(); return; }
    let body = '';
    for await (const chunk of req) body += chunk;
    let next;
    try { next = JSON.parse(body); } catch { res.writeHead(400).end(); return; }
    if (!next || typeof next.label !== 'string' || !Number.isSafeInteger(next.amountMinor)) {
      res.writeHead(400).end(); return;
    }
    // Solo se admite la etiqueta única recibida en GET; no listas ni comodín.
    const condition = req.headers['if-match'];
    if (condition !== undefined && condition !== tag()) { res.writeHead(412).end(); return; }
    order = { label: next.label, amountMinor: next.amountMinor };
    version += 1;
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(order));
  });
}

export async function runScenario(conditional) {
  const server = serverForExperiment();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}/order`;
  const get = async () => {
    const response = await fetch(url);
    return { value: await response.json(), tag: response.headers.get('etag') };
  };
  const put = async (value, tag) => fetch(url, {
    method: 'PUT', headers: { 'content-type': 'application/json', ...(tag ? { 'if-match': tag } : {}) },
    body: JSON.stringify(value),
  });
  try {
    const a = await get();
    const b = await get();
    const first = await put({ ...a.value, label: 'Urgente' }, conditional ? a.tag : null);
    const second = await put({ ...b.value, amountMinor: 1500 }, conditional ? b.tag : null);
    const statuses = [first.status, second.status];
    let afterConflict;
    if (conditional && second.status === 412) {
      const current = await get();
      afterConflict = current.value;
      const resolved = await put({ ...current.value, amountMinor: 1500 }, current.tag);
      statuses.push(resolved.status);
    }
    const final = (await get()).value;
    return { statuses, ...(afterConflict ? { afterConflict } : {}), final };
  } finally { await new Promise(resolve => server.close(resolve)); }
}
