export const labels = ['Inicio', 'Closure que conserva el array', 'Después de eliminar la referencia a la closure', 'Closure que conserva solo la longitud', 'Final'];
export function parse(text) {
  const lines = text.split(/\r?\n/);
  return labels.map(label => {
    const prefix = `${label}: `;
    const matches = lines.filter(line => line.startsWith(prefix));
    if (matches.length !== 1) throw new Error(`Lectura ausente o repetida: ${label}`);
    const value = Number(matches[0].slice(prefix.length).replace(' MiB de heap usado', ''));
    if (!Number.isFinite(value) || value < 0 || !matches[0].endsWith(' MiB de heap usado')) throw new Error('Valor de heap inválido');
    return { label, heapMiB: value };
  });
}
