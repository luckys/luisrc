// El formato es deliberadamente sencillo: no pretende decidir si el buzón existe.
export function validate({ name, email }) {
  const errors = {};
  if (!name.trim()) errors.name = 'Escribe el nombre del pedido.';
  const address = email.trim();
  if (!address) errors.email = 'Escribe una dirección de correo.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    errors.email = 'Escribe una dirección con el formato nombre@ejemplo.com.';
  }
  return errors;
}
