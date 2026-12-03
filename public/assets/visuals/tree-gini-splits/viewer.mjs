const labels = [0, 0, 0, 1, 0, 1, 1, 1];
function gini(values) {
  const p = values.reduce((a, b) => a + b, 0) / values.length;
  return 1 - p * p - (1 - p) * (1 - p);
}
export function candidates(minLeaf) {
  const total = labels.length, parent = gini(labels), result = [];
  for (let i = 1; i < total; i++) {
    if (i < minLeaf || total - i < minLeaf) continue;
    const impurity = (i * gini(labels.slice(0, i)) + (total - i) * gini(labels.slice(i))) / total;
    result.push({ threshold: i + 0.5, left: i, right: total - i, impurity, gain: parent - impurity });
  }
  return result;
}
if (typeof document !== 'undefined') {
  const select = document.querySelector('#minimum');
  function update() {
    const options = candidates(Number(select.value));
    const best = Math.min(...options.map(row => row.impurity));
    const tied = options.filter(row => Math.abs(row.impurity - best) < 1e-12);
    document.querySelector('#summary').textContent = `Mejor impureza ponderada: ${best.toFixed(3)}. Umbrales empatados: ${tied.map(row => row.threshold).join(' y ')}. El laboratorio elige ${tied[0].threshold}.`;
    document.querySelector('#rows').innerHTML = options.map(row => `<tr><th scope="row">${row.threshold}</th><td>${row.left}</td><td>${row.right}</td><td>${row.impurity.toFixed(3)}</td><td>${row.gain.toFixed(3)}</td></tr>`).join('');
  }
  select.addEventListener('change', update);
  update();
}
