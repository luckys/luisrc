import {nmsByClass} from './nms.mjs';
import {boxIoU} from './iou.mjs';

const detections = Object.freeze([
  {id: 'A', box: [0, 0, 4, 4], score: 0.9, classId: 0},
  {id: 'B', box: [1, 0, 5, 4], score: 0.8, classId: 0},
  {id: 'C', box: [10, 0, 14, 4], score: 0.7, classId: 0},
  {id: 'D', box: [0, 0, 4, 4], score: 0.6, classId: 1},
]);

export function runDemo(threshold) {
  return {kept: nmsByClass(detections, threshold).map(item => item.id),
          iouAB: boxIoU(detections[0].box, detections[1].box)};
}

export function initDemo(document) {
  const slider = document.querySelector('#threshold');
  function update() {
    const threshold = Number(slider.value);
    const {kept, iouAB} = runDemo(threshold);
    document.querySelector('#threshold-value').textContent = threshold.toFixed(2);
    document.querySelector('#result').textContent = `IoU de A y B: ${iouAB.toFixed(2)}. Se conservan: ${kept.join(', ')}.`;
    for (const detection of detections) {
      const retained = kept.includes(detection.id);
      document.querySelector(`#status-${detection.id}`).textContent = retained ? 'Conservada' : 'Suprimida';
      document.querySelector(`#box-${detection.id}`).setAttribute('opacity', retained ? '1' : '0.25');
    }
  }
  slider.addEventListener('input', update);
  update();
}
