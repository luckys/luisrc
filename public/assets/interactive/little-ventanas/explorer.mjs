import { requests, analyze } from './model.mjs'
const $ = id => document.getElementById(id)
const format = value => new Intl.NumberFormat('es', { maximumFractionDigits: 3 }).format(value)
const ns = 'http://www.w3.org/2000/svg'
function element(name, attrs, content) {
  const node = document.createElementNS(ns, name)
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
  if (content !== undefined) node.textContent = content
  return node
}
function render(event) {
  event?.preventDefault()
  try {
    const start = $('start').valueAsNumber, end = $('end').valueAsNumber
    const result = analyze(requests, start, end)
    $('error').textContent = ''
    $('results').hidden = false
    const rows = result.contributions.map(r => {
      const tr = document.createElement('tr')
      for (const value of [r.id, r.start, r.end, format(r.overlap)]) {
        const td = document.createElement('td'); td.textContent = value; tr.append(td)
      }
      return tr
    })
    $('rows').replaceChildren(...rows)
    $('occupancy').textContent = `Área en la ventana: ${format(result.area)} petición·s. Concurrencia media: ${format(result.area)} / ${format(end - start)} = ${format(result.meanOccupancy)}.`
    $('completed').textContent = result.completed ? `${result.completed} finalizadas en la ventana; tasa ${format(result.completionRate)}/s × duración media completa ${format(result.meanDuration)} s = ${format(result.naiveProduct)}. Este producto puede diferir de la concurrencia media por los bordes.` : 'No finalizó ninguna petición en esta ventana; no hay duración media de completadas.'
    const lo = Math.min(start, ...requests.map(r => r.start)), hi = Math.max(end, ...requests.map(r => r.end))
    const x = t => 55 + (t - lo) / (hi - lo) * 565
    const chart = $('chart'); chart.replaceChildren()
    chart.append(element('rect', { x: x(start), y: 12, width: x(end) - x(start), height: 145, fill: '#dbeafe' }))
    requests.forEach((r, i) => {
      const y = 34 + i * 31
      chart.append(element('text', { x: 14, y: y + 5, fill: '#17233a' }, r.id))
      chart.append(element('line', { x1: x(r.start), y1: y, x2: x(r.end), y2: y, stroke: '#1d4ed8', 'stroke-width': 7 }))
    })
    chart.append(element('text', { x: x(start), y: 175, fill: '#17233a', 'text-anchor': 'start' }, `${format(start)} s`))
    chart.append(element('text', { x: x(end), y: 175, fill: '#17233a', 'text-anchor': 'end' }, `${format(end)} s`))
  } catch (error) { $('results').hidden = true; $('error').textContent = error.message }
}
$('form').addEventListener('submit', render)
render()
