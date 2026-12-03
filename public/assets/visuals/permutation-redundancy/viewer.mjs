const base = [[0, 0, 0], [0, 0, 0], [1, 1, 1], [1, 1, 1]], labels = [0, 0, 1, 1], order = [2, 3, 0, 1];
export function calculate(columns) {
  const rows = base.map((row, i) => row.map((value, j) => columns.includes(j) ? base[order[i]][j] : value));
  const predictions = rows.map(row => Number(row.reduce((a, b) => a + b, 0) >= 2));
  const accuracy = predictions.filter((p, i) => p === labels[i]).length / labels.length;
  return { rows, predictions, accuracy };
}
if (typeof document !== 'undefined') {
  const inputs = [...document.querySelectorAll('input[name=feature]')];
  function update() {
    const selected = inputs.filter(input => input.checked).map(input => Number(input.value));
    const result = calculate(selected);
    document.querySelector('#accuracy').textContent = `${result.accuracy * 100} %`;
    document.querySelector('#drop').textContent = `${(1 - result.accuracy) * 100} puntos porcentuales`;
    document.querySelector('#rows').innerHTML = result.rows.map((row, i) => `<tr><th scope="row">${i + 1}</th><td>${row[0]}</td><td>${row[1]}</td><td>${row[2]}</td><td>${labels[i]}</td><td>${result.predictions[i]}</td></tr>`).join('');
  }
  inputs.forEach(input => input.addEventListener('change', update));
  update();
}
