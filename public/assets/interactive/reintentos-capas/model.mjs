// Reintentos secuenciales; cada intento inferior falla. El límite cuenta llamadas
// al último nivel, incluido el primer intento, para una sola solicitud inicial.
export function simulate(attempts, maxBackendCalls = null) {
  if (!Array.isArray(attempts) || attempts.length < 1 || attempts.length > 5 ||
      attempts.some(value => !Number.isInteger(value) || value < 1 || value > 5)) {
    throw new RangeError('Se requieren de una a cinco capas con uno a cinco intentos cada una');
  }
  if (maxBackendCalls !== null && (!Number.isInteger(maxBackendCalls) || maxBackendCalls < 0 || maxBackendCalls > 3125)) {
    throw new RangeError('El límite debe ser null o un entero entre 0 y 3125');
  }
  const counts = Array(attempts.length).fill(0);
  function invoke(depth) {
    for (let i = 0; i < attempts[depth]; i++) {
      if (maxBackendCalls !== null && counts.at(-1) >= maxBackendCalls) return;
      counts[depth]++;
      if (depth + 1 < attempts.length) invoke(depth + 1);
    }
  }
  invoke(0);
  return { counts, backendCalls: counts.at(-1), maxPossible: attempts.reduce((a, b) => a * b, 1) };
}
