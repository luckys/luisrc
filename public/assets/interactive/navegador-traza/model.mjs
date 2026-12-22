const groups = {
  navigation: ['module', 'microtask', 'DOMContentLoaded', 'fetch:response'],
  interaction: ['busy:start', 'busy:end', 'timer'],
};
export function selectTrace(trace, group) {
  if (!Object.hasOwn(groups, group)) throw new TypeError('Grupo desconocido');
  return groups[group].map(name => {
    const matches = trace.events.filter(event => event.name === name);
    if (matches.length !== 1 || !Number.isFinite(matches[0].time)) throw new Error(`Evento inválido: ${name}`);
    return matches[0];
  });
}
