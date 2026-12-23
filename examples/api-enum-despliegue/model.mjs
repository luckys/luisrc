const oldValues = ['pending', 'paid'];
const newValues = [...oldValues, 'refunded'];

// La petición representa un filtro, no una operación que cambia el estado.
export function acceptsRequest(server, status) {
  if (!['old', 'new'].includes(server)) throw new Error('unknown_server');
  return (server === 'old' ? oldValues : newValues).includes(status);
}

export function interpretResponse(client, status) {
  if (!['oldStrict', 'oldCautious', 'new'].includes(client)) throw new Error('unknown_client');
  if (typeof status !== 'string') return { kind: 'rejected' };
  const known = client === 'new' ? newValues : oldValues;
  if (known.includes(status)) return { kind: 'known', status };
  return client === 'oldCautious' ? { kind: 'unknown', raw: status } : { kind: 'rejected' };
}
