import {characterErrorRate} from './evaluation.mjs';
import {wordErrorRate, fieldAccuracy} from './field-evaluation.mjs';

const scenarios = {
  substitution: {reference:'importe 100', observed:'importe 900', expected:{importe:'100'}, extracted:{importe:'900'}},
  insertions: {reference:'uno', observed:'uno dos tres', expected:null, extracted:null},
  extraction: {reference:'importe 100', observed:'importe 100', expected:{importe:'100'}, extracted:{importe:'900'}},
  unicode: {reference:'café', observed:'cafe\u0301', expected:{texto:'café'}, extracted:{texto:'cafe\u0301'}},
};
export function runDemo(id) {
  if (!Object.hasOwn(scenarios,id)) throw new TypeError('escenario desconocido');
  const scenario=scenarios[id];
  return {...scenario, cer:characterErrorRate(scenario.reference,scenario.observed),
    wer:wordErrorRate(scenario.reference,scenario.observed),
    fields:scenario.expected ? fieldAccuracy(scenario.expected,scenario.extracted) : null};
}
export function initDemo(document) {
  const select=document.querySelector('#scenario');
  function update() {
    const r=runDemo(select.value);
    document.querySelector('#reference').textContent=r.reference;
    document.querySelector('#observed').textContent=r.observed;
    document.querySelector('#cer').textContent=`${r.cer.edits} / ${r.cer.referenceCharacters} = ${r.cer.rate.toFixed(3)}`;
    document.querySelector('#wer').textContent=`${r.wer.edits} / ${r.wer.referenceWords} = ${r.wer.rate.toFixed(3)}`;
    document.querySelector('#fields').textContent=r.fields ? `${r.fields.fields[0].key}: esperado ${Object.values(r.expected)[0]}, extraído ${Object.values(r.extracted)[0]}. Exactitud ${r.fields.accuracy.toFixed(3)}.` : 'No se evalúa ningún campo en este escenario.';
  }
  select.addEventListener('change',update); update();
}
