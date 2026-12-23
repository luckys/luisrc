const fields = [
  ['quantity', 1, 100],
  ['unitPriceMinor', 0, 1_000_000],
  ['discountMinor', 0, 100_000_000],
];

export function validateOrder(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, issues: [{ code: 'expected_object' }] };
  }
  const issues = [];
  for (const [field, min, max] of fields) {
    const value = input[field];
    if (!Number.isSafeInteger(value)) issues.push({ field, code: 'expected_integer' });
    else if (value < min || value > max) issues.push({ field, code: 'out_of_range' });
  }
  if (Object.keys(input).some(key => !fields.some(([field]) => field === key))) {
    issues.push({ code: 'unknown_fields' });
  }
  if (issues.length === 0 && input.discountMinor > input.quantity * input.unitPriceMinor) {
    issues.push({ field: 'discountMinor', code: 'discount_exceeds_subtotal' });
  }
  return issues.length ? { ok: false, issues } : {
    ok: true,
    value: { quantity: input.quantity, unitPriceMinor: input.unitPriceMinor, discountMinor: input.discountMinor },
  };
}
