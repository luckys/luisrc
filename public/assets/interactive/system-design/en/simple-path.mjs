const operations = {
  create: [
    [0, 1, 'POST /links', 'The browser sends https://example.org/guide as the destination.'],
    [1, 2, 'INSERT', 'The API validates the URL and attempts to store code sol7 with the destination.'],
    [2, 1, 'COMMIT confirmed', 'The database commits the write. Code sol7 is associated with the destination.'],
    [1, 0, '201 Created', 'The API returns /r/sol7 after the commit.'],
  ],
  open: [
    [0, 1, 'GET /r/sol7', 'The browser requests the short link.'],
    [1, 2, 'SELECT by code', 'The API looks up the destination for sol7.'],
    [2, 1, 'Destination found', 'The database returns https://example.org/guide.'],
    [1, 0, '302 Found · Location', 'The API returns the destination. The browser requests it separately.'],
  ],
}

const element = id => document.getElementById(id)
const leftEdges = [5, 159, 313]
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const packet = element('packet')
let animation
let operation = 'create'
let step = 0

function render() {
  const sequence = operations[operation]
  const [from, to, message, explanation] = sequence[step]
  const rightward = from < to
  const start = leftEdges[from] + (rightward ? 105 : -3)
  const end = leftEdges[to] + (rightward ? -6 : 108)

  element('signal').setAttribute('d', `M${start} 67H${end}`)
  document.querySelectorAll('[data-node]').forEach((node, index) => {
    node.classList.toggle('active', index === from || index === to)
  })
  element('position').textContent = `Step ${step + 1} of ${sequence.length}`
  element('message').textContent = message
  element('explanation').textContent = explanation
  element('previous').disabled = step === 0
  element('next').disabled = step === sequence.length - 1

  animation?.cancel()
  packet.setAttribute('cx', String(start))
  if (!reducedMotion.matches && packet.animate) {
    animation = packet.animate(
      [{ transform: 'translateX(0px)' }, { transform: `translateX(${end - start}px)` }],
      { duration: 650, easing: 'ease-in-out', fill: 'forwards' },
    )
  }
}

for (const name of Object.keys(operations)) {
  element(name).addEventListener('click', () => {
    operation = name
    step = 0
    element('create').setAttribute('aria-pressed', String(name === 'create'))
    element('open').setAttribute('aria-pressed', String(name === 'open'))
    render()
  })
}
element('previous').addEventListener('click', () => { step -= 1; render() })
element('next').addEventListener('click', () => { step += 1; render() })
reducedMotion.addEventListener('change', render)
render()
