export function calculate(hidden) {
  const observed = [20, 30, 40, 50, 60, 70];
  const mean = observed.reduce((sum, value) => sum + value, 0) / observed.length;
  return { observed: mean, imputed: mean, complete: (observed.reduce((sum, value) => sum + value, 0) + hidden * 6) / 12 };
}

if (typeof document !== 'undefined') {
  const slider = document.querySelector('#hidden');
  function update() {
    const hidden = Number(slider.value);
    const result = calculate(hidden);
    document.querySelector('#choice').textContent = hidden;
    for (const [key, value] of Object.entries(result)) {
      document.querySelector(`#${key}-value`).textContent = String(value);
      document.querySelector(`#${key}-bar`).style.width = `${value}%`;
    }
  }
  slider.addEventListener('input', update);
  update();
}
