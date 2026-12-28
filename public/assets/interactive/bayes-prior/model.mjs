export function calculate(prior, sensitivity = .9, falsePositive = .05, population = 10000) {
  if (![prior, sensitivity, falsePositive].every(x => Number.isFinite(x) && x >= 0 && x <= 1) || !Number.isSafeInteger(population) || population <= 0)
    throw new Error('Parámetros fuera del dominio')
  const trueAlerts = population * prior * sensitivity
  const falseAlerts = population * (1 - prior) * falsePositive
  const alerts = trueAlerts + falseAlerts
  return { trueAlerts, falseAlerts, alerts, posterior: alerts === 0 ? null : trueAlerts / alerts }
}
