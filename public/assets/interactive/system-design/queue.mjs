import { simulateQueue } from './queue-model.mjs'

const element = (id) => document.getElementById(id)
const arrivals = element('arrival')
const capacity = element('capacity')
const postBurst = element('post-burst')
const postBurstWrap = element('post-burst-wrap')
const modeSustained = element('mode-sustained')
const modeBurst = element('mode-burst')
const format = new Intl.NumberFormat('es-ES')
const formatAge = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 })

let mode = 'sustained'

function setMode(nextMode) {
  mode = nextMode
  modeSustained?.setAttribute('aria-pressed', String(mode === 'sustained'))
  modeBurst?.setAttribute('aria-pressed', String(mode === 'burst'))
  if (postBurstWrap) postBurstWrap.hidden = mode !== 'burst'
  const split = element('split-line')
  if (split) split.hidden = mode !== 'burst'
  render()
}

function render() {
  const incoming = arrivals.valueAsNumber
  const outgoing = capacity.valueAsNumber
  const postRate = postBurst ? postBurst.valueAsNumber : 60

  const sim = simulateQueue({
    arrivalRate: incoming,
    capacityRate: outgoing,
    duration: 60,
    mode,
    burstDuration: 30,
    postBurstRate: postRate,
  })

  element('arrival-value').value = incoming
  element('capacity-value').value = outgoing
  if (element('post-burst-value')) element('post-burst-value').value = postRate

  const x0 = 72
  const xMax = 604
  const y0 = 180
  const yH = 150
  const maxY = 18000

  const coords = sim.points.map(({ t, pending }) => {
    const x = x0 + (t / 60) * (xMax - x0)
    const clamped = Math.min(maxY, pending)
    const y = y0 - (clamped / maxY) * yH
    return [x.toFixed(1), y.toFixed(1)]
  })

  const lineD = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')
  const areaD = `${lineD} L${xMax} ${y0} L${x0} ${y0} Z`
  element('line').setAttribute('d', lineD)
  element('area')?.setAttribute('d', areaD)

  const [lastX, lastY] = coords[coords.length - 1]
  element('end-dot')?.setAttribute('cx', lastX)
  element('end-dot')?.setAttribute('cy', lastY)

  const strokeColor = sim.finalPending > 6000 ? '#f7768e' : sim.finalPending > 0 ? '#e0af68' : '#9ece6a'
  element('line').setAttribute('stroke', strokeColor)
  element('end-dot')?.setAttribute('fill', strokeColor)

  if (element('kpi-depth')) {
    element('kpi-depth').textContent = `${format.format(sim.finalPending)} msg`
  }
  if (element('kpi-rate')) {
    const sign = sim.netRate > 0 ? '+' : ''
    element('kpi-rate').textContent = `${sign}${format.format(sim.netRate)} msg/s`
  }
  if (element('kpi-age')) {
    element('kpi-age').textContent =
      sim.oldestMessageAgeSeconds === Infinity
        ? '∞ (sin consumo)'
        : `${formatAge.format(sim.oldestMessageAgeSeconds)} s`
  }

  let msg = `Al cabo de 60 segundos quedan ${format.format(sim.finalPending)} mensajes pendientes.`
  if (mode === 'burst' && sim.drainedAtSecond !== null) {
    msg += ` La cola alcanzó ${format.format(sim.peakPending)} mensajes y se vació en el segundo ${sim.drainedAtSecond}.`
  } else if (sim.finalPending > 0 && sim.oldestMessageAgeSeconds !== Infinity) {
    msg += ` El mensaje más antiguo lleva unos ${formatAge.format(sim.oldestMessageAgeSeconds)} s de retraso.`
  }
  element('result').textContent = msg
}

arrivals.addEventListener('input', render)
capacity.addEventListener('input', render)
postBurst?.addEventListener('input', render)
modeSustained?.addEventListener('click', () => setMode('sustained'))
modeBurst?.addEventListener('click', () => setMode('burst'))

for (const btn of document.querySelectorAll('[data-preset]')) {
  btn.addEventListener('click', () => {
    const [m, a, c, p] = btn.dataset.preset.split(',')
    arrivals.value = a
    capacity.value = c
    if (postBurst) postBurst.value = p
    setMode(m)
  })
}

render()
