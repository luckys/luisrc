import { calculate } from './model.mjs'
const get = id => document.getElementById(id)
const number = new Intl.NumberFormat('es', { maximumFractionDigits: 2 })
const percent = new Intl.NumberFormat('es', { style: 'percent', maximumFractionDigits: 2 })
function draw() {
  const prior = get('prior').valueAsNumber / 100
  const result = calculate(prior)
  get('prior-value').textContent = percent.format(prior)
  get('true-alerts').textContent = number.format(result.trueAlerts)
  get('false-alerts').textContent = number.format(result.falseAlerts)
  get('all-alerts').textContent = number.format(result.alerts)
  get('posterior').textContent = result.posterior === null ? 'No definida: no hay alertas esperadas' : percent.format(result.posterior)
  get('share').value = result.posterior ?? 0
}
get('prior').addEventListener('input', draw)
draw()
