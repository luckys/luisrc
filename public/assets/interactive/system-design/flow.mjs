import { flows } from './flows.mjs'

const element = id => document.getElementById(id)
const scenario = element('scenario')
const back = element('back')
const forward = element('forward')
let step = 0

for (const name of Object.keys(flows)) {
  scenario.add(new Option(name, name))
}

function render() {
  const sequence = flows[scenario.value]
  const [from, to, message] = sequence[step]
  element('from').textContent = from
  element('to').textContent = to
  element('position').textContent = `Paso ${step + 1} de ${sequence.length}`
  element('message').textContent = `${from} → ${to}. ${message}.`
  back.disabled = step === 0
  forward.disabled = step === sequence.length - 1
}

function selectScenario() {
  step = 0
  const items = flows[scenario.value].map(([from, to, message]) => {
    const item = document.createElement('li')
    item.textContent = `${from} → ${to}. ${message}.`
    return item
  })
  element('timeline').replaceChildren(...items)
  render()
}

scenario.addEventListener('change', selectScenario)
back.addEventListener('click', () => { step -= 1; render() })
forward.addEventListener('click', () => { step += 1; render() })
selectScenario()
