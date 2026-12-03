export function circular(x, h, n) {
  const result = Array(n).fill(0);
  for (let i = 0; i < x.length; i++)
    for (let j = 0; j < h.length; j++) result[(i + j) % n] += x[i] * h[j];
  return result;
}

if (typeof document !== 'undefined') {
  const select = document.querySelector('#size');
  function update() {
    const n = Number(select.value);
    const values = circular([1, 2, 3, 4], [1, 1], n);
    document.querySelector('#explanation').textContent = n === 4
      ? 'El valor 4 que correspondería al índice 4 vuelve al índice 0: 1 + 4 = 5.'
      : 'Hay espacio para los cinco valores de la salida lineal; los tres restantes son cero.';
    document.querySelector('#indices').innerHTML = '<th scope="col">Índice</th>' + values.map((_, i) => `<th scope="col">${i}</th>`).join('');
    document.querySelector('#values').innerHTML = '<th scope="row">Valor</th>' + values.map(v => `<td>${v}</td>`).join('');
  }
  select.addEventListener('change', update);
  update();
}
