const rows = ['A', 'B', 'C', 'D'].flatMap((group, i) => [1, 2].map(view => ({ id: `${group}${view}`, group, view, label: i % 2 })));
export function calculate(mode) {
  const isTrain = row => mode === 'rows' ? row.view === 1 : ['A', 'B'].includes(row.group);
  const train = rows.filter(isTrain), valid = rows.filter(row => !isTrain(row));
  const majority = entries => Number(entries.reduce((sum, row) => sum + row.label, 0) * 2 > entries.length);
  const fallback = majority(train);
  const predictions = valid.map(row => {
    const group = train.filter(example => example.group === row.group);
    return group.length ? majority(group) : fallback;
  });
  const accuracy = predictions.filter((prediction, i) => prediction === valid[i].label).length / valid.length;
  return { train, valid, predictions, accuracy };
}
if (typeof document !== 'undefined') {
  const select = document.querySelector('#mode');
  function update() {
    const result = calculate(select.value);
    document.querySelector('#train').textContent = result.train.map(row => row.id).join(', ');
    document.querySelector('#valid').textContent = result.valid.map(row => row.id).join(', ');
    document.querySelector('#accuracy').textContent = `${result.accuracy * 100} %`;
    document.querySelector('#rows').innerHTML = result.valid.map((row, i) => `<tr><th scope="row">${row.id}</th><td>${row.label}</td><td>${result.predictions[i]}</td></tr>`).join('');
  }
  select.addEventListener('change', update);
  update();
}
