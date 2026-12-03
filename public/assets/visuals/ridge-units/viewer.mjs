export function predictions(penalty) {
  const covariance = 2.5, variance = 1.25, xOffset = 2.5, averageY = 6;
  return {
    kilometers: averageY + xOffset * covariance / (variance + penalty),
    meters: averageY + xOffset * (1000 * covariance) / (1000000 * variance + penalty) * 1000,
    standardized: averageY + xOffset * covariance / (variance * (1 + penalty)),
  };
}

if (typeof document !== 'undefined') {
  const input = document.querySelector('#penalty');
  function update() {
    const result = predictions(Number(input.value));
    for (const [key, value] of Object.entries(result)) {
      document.querySelector(`#${key}-value`).textContent = value.toFixed(4);
      document.querySelector(`#${key}-bar`).style.width = `${value / 12 * 100}%`;
    }
  }
  input.addEventListener('change', update);
  update();
}
