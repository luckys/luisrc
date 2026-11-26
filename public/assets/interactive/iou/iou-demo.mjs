import {boxIoU} from './iou.mjs';

export function initIoUDemo(doc) {
  const slider = doc.getElementById('offset');
  const moving = doc.getElementById('moving');
  const overlap = doc.getElementById('overlap');
  const output = doc.getElementById('result');
  function update() {
    const x = Number(slider.value);
    moving.setAttribute('x', String(x));
    overlap.setAttribute('x', String(Math.max(20, x)));
    overlap.setAttribute('width', String(Math.max(0, Math.min(100, x + 80) - Math.max(20, x))));
    output.textContent = `Desplazamiento: ${x - 20}. IoU: ${boxIoU([20,20,100,100], [x,20,x+80,100]).toFixed(3)}`;
  }
  slider.addEventListener('input', update);
  update();
}
