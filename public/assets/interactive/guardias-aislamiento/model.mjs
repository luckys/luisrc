const base = [
  { actor: 'A y B', action: 'Abren transacciones y leen 2 personas activas.', active: 2 },
  { actor: 'A', action: 'Desactiva su propia fila; todavía no ha confirmado.', active: 2 },
  { actor: 'B', action: 'Desactiva la otra fila; todavía no ha confirmado.', active: 2 },
  { actor: 'A', action: 'Confirma. Fuera de las transacciones queda 1 persona activa.', active: 1 },
]
export function timeline(level) {
  if (!['repeatable', 'serializable'].includes(level)) throw new Error('nivel desconocido')
  return [...base, level === 'repeatable'
    ? { actor: 'B', action: 'Confirma: quedan 0 personas activas y se rompe la regla.', active: 0 }
    : { actor: 'B', action: 'En este intercalado recibe 40001 al confirmar; queda 1 persona activa.', active: 1 }]
}
