// Modelo didáctico: incrementos enteros; los IDs son únicos en la vida del ejemplo.
export function begin(state, id, amount) {
  if (!id || state.pending.some(operation => operation.id === id)) throw Error('duplicate_or_empty_id');
  if (!Number.isSafeInteger(amount)) throw Error('amount_must_be_safe_integer');
  return { ...state, pending: [...state.pending, { id, amount }] };
}

export function visible(state) {
  return state.pending.reduce((value, operation) => value + operation.amount, state.value);
}

export function receive(state, snapshot) {
  if (snapshot.version <= state.version) return state;
  const incorporated = new Set(snapshot.appliedIds);
  return {
    value: snapshot.value,
    version: snapshot.version,
    pending: state.pending.filter(operation => !incorporated.has(operation.id)),
  };
}

export function reject(state, id) {
  return { ...state, pending: state.pending.filter(operation => operation.id !== id) };
}
