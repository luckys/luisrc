const operations = {
  create: [
    {
      from: 0,
      to: 1,
      wire: 'POST /links',
      message: 'POST /links',
      explanation: 'The browser sends https://example.org/guide as the destination.',
      payload: 'POST /links {"destination":"https://example.org/guide"}',
      dbState: 'empty',
    },
    {
      from: 1,
      to: 2,
      wire: 'INSERT sol7',
      message: 'INSERT into links',
      explanation: 'The API validates the URL and attempts to store code sol7 with its destination.',
      payload: "INSERT INTO links (code, destination) VALUES ('sol7', 'https://example.org/guide')",
      dbState: 'pending',
    },
    {
      from: 2,
      to: 1,
      wire: 'COMMIT ✓',
      message: 'COMMIT confirmed',
      explanation: 'The database confirms the write. Code sol7 is now durably mapped to the destination.',
      payload: 'COMMIT; -- UNIQUE(code) enforced',
      dbState: 'committed',
    },
    {
      from: 1,
      to: 0,
      wire: '201 Created',
      message: '201 Created · /r/sol7',
      explanation: 'The API returns the short link /r/sol7 after the durable commit.',
      payload: '201 Created {"code":"sol7","shortUrl":"/r/sol7"}',
      dbState: 'committed',
    },
  ],
  open: [
    {
      from: 0,
      to: 1,
      wire: 'GET /r/sol7',
      message: 'GET /r/sol7',
      explanation: 'The browser requests the short link.',
      payload: 'GET /r/sol7 HTTP/1.1',
      dbState: 'committed',
    },
    {
      from: 1,
      to: 2,
      wire: 'SELECT sol7',
      message: 'SELECT by code',
      explanation: 'The API looks up the destination mapped to sol7 using the unique index.',
      payload: "SELECT destination FROM links WHERE code = 'sol7'",
      dbState: 'highlight',
    },
    {
      from: 2,
      to: 1,
      wire: 'Target URL',
      message: 'Destination found',
      explanation: 'The database returns https://example.org/guide.',
      payload: "row: { destination: 'https://example.org/guide' }",
      dbState: 'highlight',
    },
    {
      from: 1,
      to: 0,
      wire: '302 Found',
      message: '302 Found · Location',
      explanation: 'The API points to the destination. The browser requests it separately.',
      payload: '302 Found\nLocation: https://example.org/guide',
      dbState: 'committed',
    },
  ],
}

const element = id => document.getElementById(id)
const nodeX = [20, 246, 472]
const nodeW = 148
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const packet = element('packet')
let animation
let playTimer = null
let operation = 'create'
let step = 0

function stopAutoPlay() {
  if (playTimer !== null) {
    clearInterval(playTimer)
    playTimer = null
    const playBtn = element('play')
    if (playBtn) playBtn.textContent = 'Play'
  }
}

function renderDbState(state) {
  const tbody = element('db-rows')
  if (!tbody) return
  if (state === 'empty') {
    tbody.innerHTML = '<tr><td colspan="2" class="muted">No committed rows yet</td></tr>'
  } else if (state === 'pending') {
    tbody.innerHTML = '<tr><td class="muted">sol7 (pending…)</td><td class="muted">https://example.org/guide</td></tr>'
  } else {
    const cls = state === 'highlight' ? ' class="row-highlight"' : ''
    tbody.innerHTML = `<tr${cls}><td>sol7</td><td>https://example.org/guide</td></tr>`
  }
}

function renderPills(total) {
  const host = element('step-pills')
  if (!host) return
  host.innerHTML = ''
  for (let i = 0; i < total; i += 1) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'step-pill'
    btn.textContent = String(i + 1)
    btn.setAttribute('aria-label', `Step ${i + 1}`)
    if (i === step) btn.setAttribute('aria-current', 'step')
    btn.addEventListener('click', () => {
      stopAutoPlay()
      step = i
      render()
    })
    host.appendChild(btn)
  }
}

function render() {
  const sequence = operations[operation]
  const current = sequence[step]
  const rightward = current.from < current.to
  const start = nodeX[current.from] + (rightward ? nodeW : 0)
  const end = nodeX[current.to] + (rightward ? -6 : nodeW + 6)
  const mid = (start + end) / 2

  element('signal').setAttribute('d', `M${start} 96H${end}`)
  const pillText = element('wire-pill-text')
  const pillBg = element('wire-pill-bg')
  if (pillText && pillBg) {
    const w = Math.max(88, current.wire.length * 8 + 22)
    pillText.textContent = current.wire
    pillText.setAttribute('x', String(mid))
    pillBg.setAttribute('x', String(mid - w / 2))
    pillBg.setAttribute('width', String(w))
  }

  document.querySelectorAll('[data-node]').forEach((node, index) => {
    node.classList.toggle('active', index === current.from || index === current.to)
  })
  element('position').textContent = `Step ${step + 1} of ${sequence.length}`
  element('message').textContent = current.message
  element('explanation').textContent = current.explanation
  if (element('payload')) element('payload').textContent = current.payload
  renderDbState(current.dbState)
  renderPills(sequence.length)

  element('previous').disabled = step === 0
  element('next').disabled = step === sequence.length - 1

  animation?.cancel()
  packet.setAttribute('cx', String(start))
  if (!reducedMotion.matches && packet.animate) {
    animation = packet.animate(
      [{ transform: 'translateX(0px)' }, { transform: `translateX(${end - start}px)` }],
      { duration: 600, easing: 'ease-in-out', fill: 'forwards' },
    )
  }
}

for (const name of Object.keys(operations)) {
  element(name).addEventListener('click', () => {
    stopAutoPlay()
    operation = name
    step = 0
    element('create').setAttribute('aria-pressed', String(name === 'create'))
    element('open').setAttribute('aria-pressed', String(name === 'open'))
    render()
  })
}

element('previous').addEventListener('click', () => {
  stopAutoPlay()
  if (step > 0) { step -= 1; render() }
})

element('next').addEventListener('click', () => {
  stopAutoPlay()
  if (step < operations[operation].length - 1) { step += 1; render() }
})

element('reset')?.addEventListener('click', () => {
  stopAutoPlay()
  step = 0
  render()
})

element('play')?.addEventListener('click', () => {
  if (playTimer !== null) {
    stopAutoPlay()
    return
  }
  const len = operations[operation].length
  if (step >= len - 1) {
    step = 0
    render()
  }
  element('play').textContent = 'Pause'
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
  if (e.key === 'ArrowLeft' && step > 0) {
    stopAutoPlay()
    step -= 1
    render()
  } else if (e.key === 'ArrowRight' && step < operations[operation].length - 1) {
    stopAutoPlay()
    step += 1
    render()
  }
})

reducedMotion.addEventListener('change', render)
render()
