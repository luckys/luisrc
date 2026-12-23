// Minutos virtuales; no gestiona credenciales ni implementa autenticación.
export function simulate(events, backgroundExtends = false) {
  let lastActivity = 0;
  let previous = 0;
  let expiredReason = null;
  return events.map(({ at, type }) => {
    if (!Number.isFinite(at) || at < previous || !['user', 'background'].includes(type)) {
      throw new Error('invalid_event');
    }
    previous = at;
    if (!expiredReason) {
      if (at >= 12) expiredReason = 'absolute';
      else if (at >= lastActivity + 5) expiredReason = 'idle';
    }
    if (expiredReason) return { at, type, accepted: false, reason: expiredReason, lastActivity };
    if (type === 'user' || backgroundExtends) lastActivity = at;
    return { at, type, accepted: true, reason: null, lastActivity };
  });
}
