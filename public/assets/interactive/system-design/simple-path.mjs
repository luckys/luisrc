const operations = {
  create: [
    [0, 1, 'POST /links', 'El navegador envía https://example.org/guia como destino.'],
    [1, 2, 'INSERT', 'La API valida la URL e intenta guardar el código sol7 junto al destino.'],
    [2, 1, 'COMMIT confirmado', 'La base de datos confirma la escritura. El código sol7 queda asociado al destino.'],
    [1, 0, '201 Created', 'La API devuelve el enlace corto /r/sol7 después de la confirmación.'],
  ],
  open: [
    [0, 1, 'GET /r/sol7', 'El navegador pide abrir el enlace corto.'],
    [1, 2, 'SELECT por código', 'La API busca el destino asociado a sol7.'],
    [2, 1, 'Destino encontrado', 'La base de datos devuelve https://example.org/guia.'],
    [1, 0, '302 Found · Location', 'La API indica el destino. El navegador lo solicita en una petición aparte.'],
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
  element('position').textContent = `Paso ${step + 1} de ${sequence.length}`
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
