import {evaluateClass} from './detection-eval.mjs';
import {averagePrecision101} from './average-precision.mjs';

const references = [{imageId:'a',box:[0,0,4,4]}, {imageId:'a',box:[10,0,14,4]}];
const predictions = [
  {id:'P1',imageId:'a',box:[0,0,4,4],score:.9},
  {id:'P2',imageId:'a',box:[0,0,4,4],score:.8},
  {id:'P3',imageId:'a',box:[10,0,14,4],score:.7},
];

export function runDemo(scoreThreshold) {
  const matches = evaluateClass(references, predictions, .5, scoreThreshold).matches;
  const outcomes = matches.map(match => match.matchedReference !== null);
  const {curve, ap} = averagePrecision101(outcomes, references.length);
  const interpolated = Array.from({length:101}, (_, i) => {
    const recall = i / 100;
    return {recall, precision: Math.max(0, ...curve.filter(point => point.recall >= recall).map(point => point.precision))};
  });
  return {outcomes, curve, ap, interpolated};
}

export function initDemo(document) {
  const select = document.querySelector('#score');
  const xy = (r, p) => [50 + 340 * r, 220 - 180 * p];
  function update() {
    const {outcomes, curve, ap, interpolated} = runDemo(Number(select.value));
    document.querySelector('#summary').textContent = `Resultados: ${outcomes.map(value => value ? 'TP' : 'FP').join(', ')}. AP interpolada de 101 puntos: ${ap.toFixed(3)}.`;
    document.querySelector('#raw').setAttribute('points', curve.map(p => xy(p.recall, p.precision).join(',')).join(' '));
    document.querySelector('#samples').innerHTML = interpolated.map(p => {
      const [x,y] = xy(p.recall, p.precision); return `<circle cx="${x}" cy="${y}" r="2" fill="#5eead4"/>`;
    }).join('');
    document.querySelector('#rows').innerHTML = [0,50,51,100].map(i => `<tr><th scope="row">${interpolated[i].recall.toFixed(2)}</th><td>${interpolated[i].precision.toFixed(3)}</td></tr>`).join('');
  }
  select.addEventListener('change', update); update();
}
