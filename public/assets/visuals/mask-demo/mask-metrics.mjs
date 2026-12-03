export function maskMetrics(truth, prediction) {
  if (!Array.isArray(truth) || !truth.length || !Array.isArray(truth[0]) || !truth[0].length
      || !Array.isArray(prediction) || prediction.length !== truth.length) throw new TypeError('invalid masks');
  const width = truth[0].length;
  let tp = 0, fp = 0, fn = 0, tn = 0;
  for (let y = 0; y < truth.length; y++) {
    if (!Array.isArray(truth[y]) || !Array.isArray(prediction[y])
        || truth[y].length !== width || prediction[y].length !== width) throw new TypeError('mask shapes differ');
    for (let x = 0; x < width; x++) {
      const t = truth[y][x], p = prediction[y][x];
      if ((t !== 0 && t !== 1) || (p !== 0 && p !== 1)) throw new TypeError('expected binary masks');
      if (t && p) tp++; else if (p) fp++; else if (t) fn++; else tn++;
    }
  }
  const union = tp + fp + fn, totalPositive = 2 * tp + fp + fn;
  return {tp, fp, fn, tn, iou: union ? tp / union : null,
    dice: totalPositive ? 2 * tp / totalPositive : null};
}
