const rate=8000, hop=128;
export function windowPlan(samples) {
  if (![128,256,512,1024].includes(samples)) throw new RangeError('tamaño de ventana no admitido');
  return {samples,durationMs: samples/rate*1000,hopMs: hop/rate*1000,
    binHz: rate/samples,overlap: 1-hop/samples};
}
export function initDemo(document) {
  const select=document.querySelector('#window');
  function update() {
    const plan=windowPlan(Number(select.value));
    document.querySelector('#summary').textContent=`Ventana: ${plan.durationMs} ms. Hop: ${plan.hopMs} ms. Separación de bins: ${plan.binHz} Hz. Solapamiento: ${plan.overlap*100} %.`;
    document.querySelector('#windows').innerHTML=Array.from({length:3},(_,i)=>`<rect x="${50+i*40}" y="${40+i*40}" width="${plan.durationMs*2.5}" height="24" rx="4" fill="#5eead4" fill-opacity="0.65" stroke="#a5f3fc"/>`).join('');
    document.querySelector('#rows').innerHTML=Array.from({length:3},(_,i)=>`<tr><th scope="row">${i+1}</th><td>${i*plan.hopMs}</td><td>${i*plan.hopMs+plan.durationMs}</td></tr>`).join('');
  }
  select.addEventListener('change',update); update();
}
