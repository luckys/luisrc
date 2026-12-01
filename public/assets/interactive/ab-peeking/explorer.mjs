import { simulate } from './model.mjs'
const form = document.querySelector('#form')
function render() {
  const pB = Number(document.querySelector('#probability').value)
  const looks = Number(document.querySelector('#looks').value)
  const result = simulate({ pB, looks, batch: 1000 / looks })
  document.querySelector('#context').textContent = `A: 20 %; B: ${(pB * 100).toFixed(0)} %; ${looks} revisiones; 1.000 observaciones por grupo.`
  for (const [prefix, count] of [['final', result.finalReject], ['ever', result.everReject]]) {
    document.querySelector(`#${prefix}-count`).textContent = String(count)
    document.querySelector(`#${prefix}-percent`).textContent = `${(count / result.simulations * 100).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`
    document.querySelector(`#${prefix}-bar`).style.width = `${count / result.simulations * 100}%`
  }
}
form.addEventListener('submit', (event) => { event.preventDefault(); render() })
render()
