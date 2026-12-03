export function boxIoU(a, b) {
  for (const box of [a, b]) {
    if (!Array.isArray(box) || box.length !== 4 || !box.every(Number.isFinite)
        || box[2] <= box[0] || box[3] <= box[1]) {
      throw new TypeError('expected [x1, y1, x2, y2] with positive area');
    }
  }
  const width = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const height = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const intersection = width * height;
  const areaA = (a[2] - a[0]) * (a[3] - a[1]);
  const areaB = (b[2] - b[0]) * (b[3] - b[1]);
  return intersection / (areaA + areaB - intersection);
}
