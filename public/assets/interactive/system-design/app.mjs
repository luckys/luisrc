import { estimate } from './model.mjs'

const form = document.querySelector('#controls')
const error = document.querySelector('#error')
const output = document.querySelector('#output')
const q = (selector) => document.querySelector(selector)
const number = (id) => Number(q(id).value)
const format = (value) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(value)

function syncSlidersFromInputs() {
  if (typeof document.querySelectorAll !== 'function') return
  for (const slider of document.querySelectorAll('input[data-sync]')) {
    const target = q(`#${slider.dataset.sync}`)
    if (target) slider.value = target.value
  }
}

function update() {
  if (!form.checkValidity()) {
    error.textContent = 'Introduce valores dentro de los límites indicados.'
    output.hidden = true
    return
  }

  const hitPercent = number('#hit')
  const result = estimate({
    dailyRequests: number('#daily'),
    peakFactor: number('#peak'),
    readPercent: number('#reads'),
    hitPercent,
  })

  for (const [id, value] of [
    ['#average', result.averageRps],
    ['#peak-result', result.peakRps],
    ['#db-reads', result.dbReads],
    ['#db-writes', result.dbWrites],
  ]) {
    q(id).textContent = format(value)
  }

  const dbTotal = q('#db-total')
  if (dbTotal) dbTotal.textContent = `${format(result.dbTotalOps)} ops/s`

  const storageDay = q('#storage-day')
  if (storageDay) storageDay.textContent = `${format(result.dailyStorageMb)} MB/día`

  const barCache = q('#bar-cache')
  const barReads = q('#bar-reads')
  const barWrites = q('#bar-writes')
  if (barCache && barReads && barWrites) {
    const total = result.peakRps || 1
    barCache.style.width = `${(result.cacheReads / total) * 100}%`
    barReads.style.width = `${(result.dbReads / total) * 100}%`
    barWrites.style.width = `${(result.dbWrites / total) * 100}%`
  }

  const coldWarning = q('#cold-warning')
  if (coldWarning) {
    coldWarning.hidden = !(hitPercent <= 10 && result.peakReads > 0)
  }

  syncSlidersFromInputs()
  error.textContent = ''
  output.hidden = false
}

form.addEventListener('input', update)
form.addEventListener('submit', (event) => {
  event.preventDefault()
  update()
})

if (typeof document.querySelectorAll === 'function') {
  for (const slider of document.querySelectorAll('input[data-sync]')) {
    slider.addEventListener('input', () => {
      const target = q(`#${slider.dataset.sync}`)
      if (target) {
        target.value = slider.value
        update()
      }
    })
  }
  for (const btn of document.querySelectorAll('[data-preset]')) {
    btn.addEventListener('click', () => {
      const [daily, peak, reads, hit] = btn.dataset.preset.split(',')
      q('#daily').value = daily
      q('#peak').value = peak
      q('#reads').value = reads
      q('#hit').value = hit
      update()
    })
  }
}

update()
