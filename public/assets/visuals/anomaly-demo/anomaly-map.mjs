function validateGrid(grid) {
  return Array.isArray(grid) && grid.length > 0 && Array.isArray(grid[0]) && grid[0].length > 0
    && grid.every(row => Array.isArray(row) && row.length === grid[0].length
      && row.every(n => Number.isFinite(n) && n >= 0 && n <= 1));
}

export function residualMap(input, reconstruction) {
  if (!validateGrid(input) || !validateGrid(reconstruction) || input.length !== reconstruction.length
      || input[0].length !== reconstruction[0].length) throw new TypeError('invalid image shapes or values');
  let score = 0;
  const map = input.map((row,y) => row.map((pixel,x) => {
    const residual = Math.abs(pixel - reconstruction[y][x]);
    score = Math.max(score, residual);
    return residual;
  }));
  return {map, score};
}

export function thresholdMap(map, threshold) {
  if (!validateGrid(map) || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new TypeError('invalid map or threshold');
  }
  return map.map(row => row.map(value => value > threshold ? 1 : 0));
}
