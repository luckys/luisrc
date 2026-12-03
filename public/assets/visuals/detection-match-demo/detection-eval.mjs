import {boxIoU} from './iou.mjs';

// One class at a time; no crowd, ignored instances, area ranges or COCO AP.
export function evaluateClass(references, predictions, iouThreshold, scoreThreshold) {
  if (!Array.isArray(references) || !Array.isArray(predictions)
      || !Number.isFinite(iouThreshold) || iouThreshold <= 0 || iouThreshold > 1
      || !Number.isFinite(scoreThreshold) || scoreThreshold < 0 || scoreThreshold > 1) {
    throw new TypeError('invalid inputs or thresholds');
  }
  for (const ref of references) {
    if (!ref || typeof ref.imageId !== 'string' || !ref.imageId.trim()) throw new TypeError('invalid reference');
    boxIoU(ref.box, ref.box);
  }
  const ids = new Set();
  const ranked = predictions.map((pred, index) => {
    if (!pred || typeof pred.id !== 'string' || !pred.id.trim() || ids.has(pred.id)
        || typeof pred.imageId !== 'string' || !pred.imageId.trim()
        || !Number.isFinite(pred.score) || pred.score < 0 || pred.score > 1) throw new TypeError('invalid prediction');
    boxIoU(pred.box, pred.box);
    ids.add(pred.id);
    return {pred,index};
  }).filter(({pred}) => pred.score >= scoreThreshold)
    .sort((a,b) => b.pred.score - a.pred.score || a.index - b.index);
  const used = new Set(), matches = [];
  for (const {pred} of ranked) {
    let best = null, bestIoU = iouThreshold;
    for (let i = 0; i < references.length; i++) {
      if (used.has(i) || references[i].imageId !== pred.imageId) continue;
      const iou = boxIoU(pred.box, references[i].box);
      if (iou >= iouThreshold && (best === null || iou > bestIoU)) { best = i; bestIoU = iou; }
    }
    if (best !== null) used.add(best);
    matches.push({id:pred.id, matchedReference:best});
  }
  const tp = used.size, fp = matches.length - tp, fn = references.length - tp;
  return {matches, tp, fp, fn, precision: tp + fp ? tp / (tp + fp) : null,
    recall: tp + fn ? tp / (tp + fn) : null};
}
