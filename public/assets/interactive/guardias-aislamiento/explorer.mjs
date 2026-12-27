import { timeline } from './model.mjs'
const level = document.querySelector('#level')
const next = document.querySelector('#next')
const reset = document.querySelector('#reset')
let index = 0
function render() {
  const steps = timeline(level.value)
  const step = steps[index]
  document.querySelector('#counter').textContent = `Paso ${index + 1} de ${steps.length}`
  document.querySelector('#action').textContent = `${step.actor}: ${step.action}`
  document.querySelector('#active').textContent = step.active
  next.disabled = index === steps.length - 1
}
next.addEventListener('click', () => { index++; render() })
reset.addEventListener('click', () => { index = 0; render() })
level.addEventListener('change', () => { index = 0; render() })
render()
