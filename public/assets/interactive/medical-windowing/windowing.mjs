// DICOM default LINEAR VOI, normalized to [0, 1]; no modality or presentation LUT.
export function linearWindow(x, center, width) {
  if (![x, center, width].every(Number.isFinite) || width < 1) throw new RangeError('finite inputs and width >= 1 required');
  const low = center - 0.5 - (width - 1) / 2;
  const high = center - 0.5 + (width - 1) / 2;
  if (x <= low) return 0;
  if (x > high) return 1;
  return (x - (center - 0.5)) / (width - 1) + 0.5;
}
