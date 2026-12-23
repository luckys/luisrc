import { flows } from './flows.mjs'

const SVG_NS = 'http://www.w3.org/2000/svg'
const element = (id) => document.getElementById(id)
const scenario = element('scenario')
const back = element('back')
const forward = element('forward')
const playBtn = element('play')
const resetBtn = element('reset')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

let step = 0
let playTimer = null
let activeAnim = null

const COLORS = {
  request: '#7dcfff',
  ok: '#9ece6a',
  warn: '#e0af68',
  error: '#f7768e',
}

const NODE_COLORS = {
  client: '#7aa2f7',
  lb: '#7aa2f7',
  api: '#7aa2f7',
  cache: '#7dcfff',
  primary: '#e0af68',
  replica: '#7dcfff',
  publisher: '#bb9af7',
  queue: '#bb9af7',
  worker: '#bb9af7',
}

function svgEl(tag, attrs = {}, text = null) {
  const node = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v))
  if (text !== null) node.textContent = text
  return node
}

function stopAutoPlay() {
  if (playTimer !== null) {
    clearInterval(playTimer)
    playTimer = null
    if (playBtn) playBtn.textContent = 'Reproducir'
  }
}

for (const name of Object.keys(flows)) {
  scenario.add(new Option(name, name))
}

function drawTopology(flow) {
  const edgesLayer = element('edges-layer')
  const nodesLayer = element('nodes-layer')
  edgesLayer.replaceChildren()
  nodesLayer.replaceChildren()

  const byId = Object.fromEntries(flow.nodes.map((n) => [n.id, n]))
  for (const [a, b] of flow.edges) {
    const na = byId[a]
    const nb = byId[b]
    if (!na || !nb) continue
    edgesLayer.appendChild(svgEl('line', { class: 'flow-edge', x1: na.x, y1: na.y, x2: nb.x, y2: nb.y }))
  }

  for (const n of flow.nodes) {
    const g = svgEl('g', { class: 'flow-node', 'data-node-id': n.id, transform: `translate(${n.x - 56} ${n.y - 24})` })
    const accent = NODE_COLORS[n.role] || '#7aa2f7'
    g.appendChild(svgEl('rect', { width: 112, height: 48, rx: 10 }))
    g.appendChild(svgEl('circle', { cx: 14, cy: 24, r: 4, fill: accent }))
    g.appendChild(svgEl('text', { x: 60, y: 29 }, n.label))
    nodesLayer.appendChild(g)
  }
}

function renderPills(total) {
  const host = element('step-pills')
  if (!host) return
  host.replaceChildren()
  for (let i = 0; i < total; i += 1) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'step-pill'
    btn.textContent = String(i + 1)
    btn.setAttribute('aria-label', `Paso ${i + 1}`)
    if (i === step) btn.setAttribute('aria-current', 'step')
    btn.addEventListener('click', () => {
      stopAutoPlay()
      step = i
      render()
    })
    host.appendChild(btn)
  }
}

function renderStateChips(state) {
  const host = element('state-chips')
  if (!host) return
  host.replaceChildren()
  for (const [k, v, tone] of state || []) {
    const badge = document.createElement('span')
    badge.className = 'badge'
    if (tone) badge.dataset.tone = tone
    const strong = document.createElement('strong')
    strong.textContent = `${k}:`
    badge.append(strong, document.createTextNode(` ${v}`))
    host.appendChild(badge)
  }
}

function render() {
  const flow = flows[scenario.value]
  const current = flow.steps[step]
  const byId = Object.fromEntries(flow.nodes.map((n) => [n.id, n]))
  const fromNode = byId[current.from]
  const toNode = byId[current.to]

  for (const el of document.querySelectorAll('.flow-node')) {
    el.classList.remove('active-from', 'active-to', 'active-error', 'active-warn', 'active-ok')
    const id = el.getAttribute('data-node-id')
    if (id === current.from) el.classList.add('active-from')
    if (id === current.to) {
      const cls = current.kind === 'error' ? 'active-error' : current.kind === 'warn' ? 'active-warn' : current.kind === 'ok' ? 'active-ok' : 'active-to'
      el.classList.add(cls)
    }
  }

  const activeLayer = element('active-layer')
  activeLayer.replaceChildren()
  activeAnim?.cancel()

  if (fromNode && toNode) {
    const dx = toNode.x - fromNode.x
    const dy = toNode.y - fromNode.y
    const dist = Math.hypot(dx, dy) || 1
    const ux = dx / dist
    const uy = dy / dist
    const pad = 58
    const x1 = fromNode.x + ux * pad
    const y1 = fromNode.y + uy * (Math.abs(uy) > 0.5 ? 26 : 16)
    const isError = current.kind === 'error'
    const endDist = isError ? dist * 0.55 : dist - pad
    const x2 = fromNode.x + ux * endDist
    const y2 = fromNode.y + uy * (isError ? endDist * 0.5 : Math.abs(uy) > 0.5 ? dist - 26 : 16)
    const color = COLORS[current.kind] || COLORS.request

    const lineAttrs = {
      x1,
      y1,
      x2,
      y2,
      stroke: color,
      'stroke-width': 2.8,
    }
    if (isError) {
      lineAttrs['stroke-dasharray'] = '5 4'
    } else {
      lineAttrs['marker-end'] = `url(#arr-${current.kind || 'request'})`
    }
    activeLayer.appendChild(svgEl('line', lineAttrs))

    if (isError) {
      activeLayer.appendChild(
        svgEl('path', {
          d: `M${x2 - 7} ${y2 - 7} L${x2 + 7} ${y2 + 7} M${x2 + 7} ${y2 - 7} L${x2 - 7} ${y2 + 7}`,
          stroke: color,
          'stroke-width': 3,
          'stroke-linecap': 'round',
        }),
      )
    } else {
      const dot = svgEl('circle', { cx: x1, cy: y1, r: 5, fill: color })
      activeLayer.appendChild(dot)
      if (!reducedMotion.matches && dot.animate) {
        activeAnim = dot.animate(
          [{ transform: 'translate(0px, 0px)' }, { transform: `translate(${x2 - x1}px, ${y2 - y1}px)` }],
          { duration: 600, easing: 'ease-in-out', fill: 'forwards' },
        )
      }
    }

    const mx = (x1 + x2) / 2
    const my = (y1 + y2) / 2 - 16
    const pillW = Math.max(84, current.label.length * 7.2 + 20)
    activeLayer.appendChild(
      svgEl('rect', {
        x: mx - pillW / 2,
        y: my - 11,
        width: pillW,
        height: 22,
        rx: 6,
        fill: '#24283b',
        stroke: color,
        'stroke-width': 1.2,
      }),
    )
    const labelEl = svgEl(
      'text',
      {
        x: mx,
        y: my + 4,
        'text-anchor': 'middle',
        fill: '#e6ecff',
        'font-size': 11,
        'font-weight': 600,
        'font-family': "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
      },
      current.label,
    )
    activeLayer.appendChild(labelEl)
  }

  element('position').textContent = `Paso ${step + 1} de ${flow.steps.length} · ${fromNode?.label || current.from} → ${toNode?.label || current.to}`
  element('message').textContent = current.detail
  renderStateChips(current.state)
  renderPills(flow.steps.length)
  back.disabled = step === 0
  forward.disabled = step === flow.steps.length - 1
}

function selectScenario() {
  stopAutoPlay()
  step = 0
  const flow = flows[scenario.value]
  if (element('scenario-summary')) element('scenario-summary').textContent = flow.summary
  drawTopology(flow)

  const byId = Object.fromEntries(flow.nodes.map((n) => [n.id, n.label]))
  const items = flow.steps.map((s) => {
    const item = document.createElement('li')
    item.textContent = `${byId[s.from] || s.from} → ${byId[s.to] || s.to} (${s.label}): ${s.detail}`
    return item
  })
  element('timeline').replaceChildren(...items)
  render()
}

scenario.addEventListener('change', selectScenario)
back.addEventListener('click', () => {
  stopAutoPlay()
  if (step > 0) { step -= 1; render() }
})
forward.addEventListener('click', () => {
  stopAutoPlay()
  if (step < flows[scenario.value].steps.length - 1) { step += 1; render() }
})
resetBtn?.addEventListener('click', () => {
  stopAutoPlay()
  step = 0
  render()
})
playBtn?.addEventListener('click', () => {
  if (playTimer !== null) {
    stopAutoPlay()
    return
  }
  const len = flows[scenario.value].steps.length
  if (step >= len - 1) {
    step = 0
    render()
  }
  playBtn.textContent = 'Pausar'
  playTimer = setInterval(() => {
    if (step >= len - 1) {
      stopAutoPlay()
      return
    }
    step += 1
    render()
  }, 1500)
})

document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return
  const len = flows[scenario.value].steps.length
  if (e.key === 'ArrowLeft' && step > 0) {
    stopAutoPlay()
    step -= 1
    render()
  } else if (e.key === 'ArrowRight' && step < len - 1) {
    stopAutoPlay()
    step += 1
    render()
  }
})

selectScenario()
