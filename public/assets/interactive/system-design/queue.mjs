const element = id => document.getElementById(id)
const arrivals = element('arrival')
const capacity = element('capacity')
const format = new Intl.NumberFormat('es-ES')

function render() {
  const incoming = arrivals.valueAsNumber
  const outgoing = capacity.valueAsNumber
  const pending = Math.max(0, incoming - outgoing) * 60
  const y = 135 - pending / 18000 * 115

  element('arrival-value').value = incoming
  element('capacity-value').value = outgoing
  element('line').setAttribute('d', `M56 135L318 ${y}`)
  element('result').textContent = `Al cabo de 60 segundos quedan ${format.format(pending)} mensajes pendientes.`
}

arrivals.addEventListener('input', render)
capacity.addEventListener('input', render)
render()
