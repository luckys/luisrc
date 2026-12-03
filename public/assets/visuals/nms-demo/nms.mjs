import {boxIoU} from './iou.mjs';

export function nmsByClass(detections, threshold) {
  if (!Array.isArray(detections) || !Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new TypeError('invalid detections or threshold');
  }
  const ranked = detections.map((detection, index) => {
    if (!detection || !Number.isInteger(detection.classId) || detection.classId < 0
        || !Number.isFinite(detection.score) || detection.score < 0 || detection.score > 1) {
      throw new TypeError('invalid class or score');
    }
    boxIoU(detection.box, detection.box); // validate even when there is only one candidate
    return {detection, index};
  }).sort((a, b) => b.detection.score - a.detection.score || a.index - b.index);
  const kept = [];
  for (const {detection} of ranked) {
    if (!kept.some(other => other.classId === detection.classId && boxIoU(other.box, detection.box) > threshold)) {
      kept.push(detection);
    }
  }
  return kept;
}
