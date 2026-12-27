import { calculate } from './model.mjs'
const input = document.querySelector('#overlap')
function render() {
  const overlap = Number(input.value)
  const r = calculate(1000, 10, 10, overlap)
  document.querySelector('#count').textContent = overlap
  document.querySelector('#result').textContent = `${r.success} de 1.000 solicitudes exitosas (${(r.fraction * 100).toFixed(2)} %); ${r.failed} fallidas.`
  document.querySelector('#independent').textContent = `Con independencia estadística, la tasa esperada sería ${(r.independent * 100).toFixed(2)} %; no describe necesariamente esta secuencia.`
}
input.addEventListener('input', render)
render()
