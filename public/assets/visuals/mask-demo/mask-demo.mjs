import {maskMetrics} from './mask-metrics.mjs';

export function initialMasks() {
  return {truth: [[1,1,0],[1,0,0],[0,0,0]], prediction: [[1,0,0],[1,1,0],[0,0,0]]};
}
export function flip(mask, row, col) {
  if (!Number.isInteger(row) || !Number.isInteger(col) || !mask[row] || (mask[row][col] !== 0 && mask[row][col] !== 1)) throw new TypeError('invalid pixel');
  return mask.map((line, i) => line.map((value, j) => i === row && j === col ? 1 - value : value));
}
export const calculate = (truth, prediction) => maskMetrics(truth, prediction);

export function initDemo(document) {
  let masks = initialMasks();
  const buttons = {truth: [], prediction: []};
  for (const [key,label] of [['truth','Referencia'],['prediction','Predicción']]) {
    const container = document.querySelector(`#${key}`);
    for (let row=0; row<3; row++) for (let col=0; col<3; col++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'pixel';
      button.setAttribute('aria-label', `${label}: fila ${row+1}, columna ${col+1}`);
      button.addEventListener('click', () => { masks[key] = flip(masks[key], row, col); update(); });
      buttons[key].push(button); container.append(button);
    }
  }
  function update() {
    for (const key of ['truth','prediction']) buttons[key].forEach((button,index) => {
      const active=masks[key][Math.floor(index/3)][index%3];
      button.textContent = String(active); button.setAttribute('aria-pressed',String(Boolean(active)));
    });
    const m=calculate(masks.truth,masks.prediction);
    const fmt = value => value === null ? 'indefinido' : value.toFixed(3);
    document.querySelector('#metrics').textContent = `TP ${m.tp}, FP ${m.fp}, FN ${m.fn}, TN ${m.tn}. IoU ${fmt(m.iou)}; Dice ${fmt(m.dice)}.`;
    document.querySelector('#comparison').innerHTML = masks.truth.map((line,row) => '<tr>'+line.map((truth,col) => {
      const prediction=masks.prediction[row][col];
      const type=truth ? (prediction ? 'TP' : 'FN') : (prediction ? 'FP' : 'TN');
      return `<td>${type}</td>`;
    }).join('')+'</tr>').join('');
  }
  document.querySelector('#reset').addEventListener('click', () => { masks=initialMasks(); update(); });
  update();
}
