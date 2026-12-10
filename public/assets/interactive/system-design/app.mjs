import { estimate } from './model.mjs'
const form = document.querySelector('#controls')
const error = document.querySelector('#error')
const output = document.querySelector('#output')
const number = id => Number(document.querySelector(id).value)
const format = value => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(value)
function update() {
  if (!form.checkValidity()) {
    error.textContent = 'Introduce valores dentro de los límites indicados.'
    output.hidden = true
    return
  }
  const result = estimate({ dailyRequests: number('#daily'), peakFactor: number('#peak'), readPercent: number('#reads'), hitPercent: number('#hit') })
  for (const [id, value] of [['#average', result.averageRps], ['#peak-result', result.peakRps], ['#db-reads', result.dbReads], ['#db-writes', result.dbWrites]]) {
    document.querySelector(id).textContent = format(value)
  }
  error.textContent = ''
  output.hidden = false
}
form.addEventListener('input', update)
form.addEventListener('submit', event => { event.preventDefault(); update() })
update()
