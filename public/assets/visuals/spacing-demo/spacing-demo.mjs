// Rejilla sintética 1D del laboratorio; no interpola imágenes ni lee DICOM.
function roundEven(value) {
  const lower=Math.floor(value), fraction=value-lower;
  if (fraction < .5) return lower;
  if (fraction > .5) return lower+1;
  return lower % 2 === 0 ? lower : lower+1;
}
export function calculate(requested) {
  if (!Number.isFinite(requested) || requested < .1 || requested > 33) throw new RangeError('espaciado fuera del rango de la demo');
  const extent=(12-1)*3, intervals=roundEven(extent/requested);
  return {extent, samples: intervals+1, effective: extent/intervals};
}
export function initDemo(document) {
  const select=document.querySelector('#spacing');
  function update() {
    const requested=Number(select.value), result=calculate(requested);
    document.querySelector('#summary').textContent=`Solicitado: ${requested.toFixed(2)} mm. Nueva rejilla: ${result.samples} muestras, espaciado efectivo ${result.effective.toFixed(4)} mm; extremos separados ${result.extent} mm.`;
    document.querySelector('#new-ticks').innerHTML=Array.from({length:result.samples},(_,i)=>{
      const x=40+400*i/(result.samples-1); return `<line x1="${x}" x2="${x}" y1="105" y2="125" stroke="#5eead4" stroke-width="2"/>`;
    }).join('');
    document.querySelector('#old-ticks').innerHTML=Array.from({length:12},(_,i)=>{
      const x=40+400*i/11; return `<line x1="${x}" x2="${x}" y1="45" y2="65" stroke="#fb923c" stroke-width="3"/>`;
    }).join('');
  }
  select.addEventListener('change',update); update();
}
