import {assignWordsToCells} from './table-cells.mjs';

const cells = [
  {id:'r1c1',bbox:[0,0,50,20]}, {id:'r1c2',bbox:[50,0,100,20]},
  {id:'r2c1',bbox:[0,20,50,40]}, {id:'r2c2',bbox:[50,20,100,40]},
];
export function runDemo(x) {
  if (!Number.isInteger(x) || x < 35 || x > 65) throw new RangeError('posición fuera de rango');
  const words=[{id:'a',text:'Manzana',bbox:[2,22,30,30]}, {id:'b',text:'2',bbox:[x,22,x+5,30]}];
  return assignWordsToCells(cells,words);
}
export function initDemo(document) {
  const slider=document.querySelector('#position');
  function update() {
    const x=Number(slider.value), result=runDemo(x);
    document.querySelector('#position-value').textContent=String(x);
    document.querySelector('#word-box').setAttribute('x',String(20+4*x));
    const found=result.cells.find(cell=>cell.words.some(word=>word.id==='b'));
    document.querySelector('#summary').textContent=found ? `La caja de «2» se asigna a ${found.id}.` : 'La caja de «2» cruza el límite y queda sin asignar.';
    document.querySelector('#rows').innerHTML=result.cells.map(cell=>`<tr><th scope="row">${cell.id}</th><td>${cell.words.map(word=>word.text).join(', ') || 'Vacía'}</td></tr>`).join('');
  }
  slider.addEventListener('input',update); update();
}
