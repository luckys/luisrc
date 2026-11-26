// Standard HSV for display: hue in degrees, saturation and value from 0 to 1.
export function rgbToHsv(red, green, blue) {
  if (![red, green, blue].every(n => Number.isInteger(n) && n >= 0 && n <= 255)) {
    throw new TypeError('RGB channels must be integers between 0 and 255');
  }
  const [r, g, b] = [red, green, blue].map(n => n / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  let h = null;
  if (delta !== 0) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
    if (h < 0) h += 360;
  }
  return {h, s: max === 0 ? 0 : delta / max, v: max};
}
