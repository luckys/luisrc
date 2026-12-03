// Same illustrative cost formula as costs.py; no discounting or unmodeled costs.
export function compare(months, serviceMonthlyHours) {
  if (!Number.isInteger(months) || months < 1 || months > 36 || !Number.isInteger(serviceMonthlyHours) || serviceMonthlyHours < 0 || serviceMonthlyHours > 50) throw new RangeError('invalid assumptions');
  const hourly=80;
  const modular=(90+months*12)*hourly+months*500;
  const service=(260+months*serviceMonthlyHours)*hourly+months*900;
  return {modular, service, difference:service-modular};
}
