export function values(alpha) {
  const targets = [0, 1, 0, 1, 0, 1, 0, 1];
  return targets.map(target => ({ target, global: (target + alpha * 0.5) / (1 + alpha), oof: 0.5 }));
}

if (typeof document !== 'undefined') {
  const input = document.querySelector('#alpha');
  function update() {
    const alpha = Number(input.value);
    document.querySelector('#alpha-value').textContent = alpha;
    document.querySelector('#rows').innerHTML = values(alpha).map((row, i) =>
      `<tr><th scope="row">${i + 1}</th><td>${row.target}</td><td>${row.global.toFixed(3)}</td><td>${row.oof.toFixed(3)}</td></tr>`).join('');
  }
  input.addEventListener('input', update);
  update();
}
