const a = [0, 0, 1, 1], b = [0, 0, 0, 1];
function sequences() {
  const result = [];
  for (let i = 0; i < 256; i++) result.push([i % 4, Math.floor(i / 4) % 4, Math.floor(i / 16) % 4, Math.floor(i / 64) % 4]);
  return result;
}
export function distribution(paired) {
  const indices = sequences(), counts = new Map();
  for (const first of indices) {
    for (const second of paired ? [first] : indices) {
      const diff = (first.reduce((sum, i) => sum + a[i], 0) - second.reduce((sum, i) => sum + b[i], 0)) / 4;
      counts.set(diff, (counts.get(diff) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((x, y) => x[0] - y[0]);
}
if (typeof document !== 'undefined') {
  const select = document.querySelector('#mode');
  function update() {
    const paired = select.value === 'paired', counts = distribution(paired), total = paired ? 256 : 65536;
    document.querySelector('#total').textContent = total.toLocaleString('es-ES');
    document.querySelector('#interval').textContent = paired ? '[0; 0,75]' : '[−0,5; 0,75]';
    document.querySelector('#rows').innerHTML = counts.map(([value, count]) => `<tr><th scope="row">${value}</th><td>${count}</td><td>${(count / total * 100).toFixed(2)} %<div class="track" aria-hidden="true"><div class="bar" style="width:${count / total * 100}%"></div></div></td></tr>`).join('');
  }
  select.addEventListener('change', update);
  update();
}
