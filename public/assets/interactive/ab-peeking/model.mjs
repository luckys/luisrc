// Simulación educativa: contraste normal bilateral de dos proporciones.
function erfc(x) {
  const t = 1 / (1 + 0.5 * x)
  return t * Math.exp(-x*x - 1.26551223 + t*(1.00002368 + t*(0.37409196 + t*(0.09678418 + t*(-0.18628806 + t*(0.27886807 + t*(-1.13520398 + t*(1.48851587 + t*(-0.82215223 + t*0.17087277)))))))))
}
export function pValue(a, b, n) {
  if (!Number.isInteger(n) || n < 1 || !Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a > n || b > n) throw new RangeError('invalid counts')
  const pooled = (a + b) / (2 * n)
  if (pooled === 0 || pooled === 1) return 1
  const standardError = Math.sqrt(pooled * (1 - pooled) * 2 / n)
  return Math.min(1, erfc(Math.abs(b / n - a / n) / standardError / Math.SQRT2))
}
function randomGenerator(seed) {
  let state = seed >>> 0
  return () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296 }
}
export function simulate({ simulations = 1000, looks = 10, batch = 100, pA = 0.2, pB = 0.2, alpha = 0.05, seed = 324508639 } = {}) {
  if (!Number.isInteger(simulations) || simulations < 1 || simulations > 3000 || !Number.isInteger(looks) || looks < 1 || looks > 20 || !Number.isInteger(batch) || batch < 1 || batch > 1000 || looks * batch > 2000 || !Number.isFinite(pA) || pA < 0.05 || pA > 0.95 || !Number.isFinite(pB) || pB < 0.05 || pB > 0.95 || !Number.isFinite(alpha) || alpha <= 0 || alpha >= 1 || !Number.isInteger(seed) || seed < 1 || seed > 0xffffffff) throw new RangeError('invalid simulation parameters')
  const random = randomGenerator(seed)
  let finalReject = 0, everReject = 0
  for (let experiment = 0; experiment < simulations; experiment++) {
    let a = 0, b = 0, ever = false
    for (let look = 1; look <= looks; look++) {
      for (let sample = 0; sample < batch; sample++) {
        a += random() < pA ? 1 : 0
        b += random() < pB ? 1 : 0
      }
      const rejected = pValue(a, b, look * batch) < alpha
      if (rejected) ever = true
      if (look === looks && rejected) finalReject++
    }
    if (ever) everReject++
  }
  return { simulations, looks, batch, pA, pB, alpha, seed, finalReject, everReject }
}
