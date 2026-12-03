import {residualMap, thresholdMap} from './anomaly-map.mjs';

const input = [[.1,.5],[.2,.8]];
const reconstruction = [[.1,.2],[.1,.8]];
export function runDemo(threshold) {
  const {map, score} = residualMap(input, reconstruction);
  return {map, score, mask: thresholdMap(map, threshold)};
}
export function initDemo(document) {
  const slider = document.querySelector('#threshold');
  function update() {
    const threshold=Number(slider.value), {map,score,mask}=runDemo(threshold);
    document.querySelector('#threshold-value').textContent=threshold.toFixed(2);
    document.querySelector('#summary').textContent=`Score de imagen (máximo): ${score.toFixed(2)}. Píxeles señalados: ${mask.flat().reduce((a,b)=>a+b,0)} de 4.`;
    document.querySelector('#rows').innerHTML=map.flatMap((row,y)=>row.map((value,x)=>{
      const marked=mask[y][x]===1;
      return `<tr><th scope="row">${y+1}, ${x+1}</th><td>${input[y][x].toFixed(1)}</td><td>${reconstruction[y][x].toFixed(1)}</td><td>${value.toFixed(1)}</td><td>${marked?'Sí':'No'}</td></tr>`;
    })).join('');
    document.querySelector('#grid').innerHTML=mask.flatMap((row,y)=>row.map((value,x)=>`<span class="pixel ${value?'marked':''}" aria-label="Fila ${y+1}, columna ${x+1}: ${value?'señalada':'no señalada'}">${value}</span>`)).join('');
  }
  slider.addEventListener('input',update); update();
}
