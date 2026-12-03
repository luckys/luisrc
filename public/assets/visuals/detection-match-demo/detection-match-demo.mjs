import {evaluateClass} from './detection-eval.mjs';
import {boxIoU} from './iou.mjs';

const references = [
  {imageId: 'img', box: [0, 0, 10, 10]},
  {imageId: 'img', box: [20, 0, 30, 10]},
];
const predictions = [
  {id: 'P1', imageId: 'img', box: [0, 0, 8, 10], score: .9},
  {id: 'P2', imageId: 'img', box: [0, 0, 7, 10], score: .8},
  {id: 'P3', imageId: 'img', box: [40, 0, 44, 10], score: .6},
];

export function runDemo(iouThreshold, scoreThreshold) {
  return {...evaluateClass(references, predictions, iouThreshold, scoreThreshold),
    iouA: predictions.map(pred => boxIoU(pred.box, references[0].box))};
}

export function initDemo(document) {
  const iou = document.querySelector('#iou'), score = document.querySelector('#score');
  const format = value => value === null ? 'indefinida' : value.toFixed(3);
  function update() {
    const result = runDemo(Number(iou.value), Number(score.value));
    document.querySelector('#iou-value').textContent = Number(iou.value).toFixed(2);
    document.querySelector('#score-value').textContent = Number(score.value).toFixed(2);
    document.querySelector('#summary').textContent = `TP ${result.tp}, FP ${result.fp}, FN ${result.fn}. Precision ${format(result.precision)}; recall ${format(result.recall)}.`;
    for (const pred of predictions) {
      const match = result.matches.find(item => item.id === pred.id);
      const status = !match ? 'Filtrada por score' : match.matchedReference === null ? 'FP' : `TP con ${['A', 'B'][match.matchedReference]}`;
      document.querySelector(`#status-${pred.id}`).textContent = status;
      document.querySelector(`#box-${pred.id}`).setAttribute('opacity', match ? '1' : '0.2');
    }
  }
  iou.addEventListener('input', update); score.addEventListener('input', update); update();
}
