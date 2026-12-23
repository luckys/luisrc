// Casos inventados: el número debe mantenerse en unidades menores EUR.
export const cases = {
  baseline: { amountMinor: 1250, currency: 'EUR' },
  added: { amountMinor: 1250, currency: 'EUR', label: 'Libro' },
  wrongUnit: { amountMinor: 1250, currency: 'EUR' },
};
export function assess(name, strict) {
  const value = cases[name];
  if (!value) throw new Error('unknown_case');
  const known = ['amountMinor', 'currency'];
  const fieldsAccepted = Number.isSafeInteger(value.amountMinor) && value.amountMinor > 0 && value.currency === 'EUR' &&
    (!strict || Object.keys(value).every(key => known.includes(key)));
  const producerCents = name === 'wrongUnit' ? value.amountMinor * 100 : value.amountMinor;
  const consumerCents = value.amountMinor;
  return { fieldsAccepted, producerCents, consumerCents, sameMeaning: producerCents === consumerCents };
}
