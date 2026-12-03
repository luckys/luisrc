const SAMPLE_RATE = 8000;
export function alias(frequency) {
  if (!Number.isFinite(frequency) || frequency < 0) throw new RangeError('frecuencia inválida');
  const remainder=frequency % SAMPLE_RATE;
  return {frequency: remainder > SAMPLE_RATE/2 ? SAMPLE_RATE-remainder : remainder,
    sign: remainder > SAMPLE_RATE/2 ? -1 : 1,
    degenerate: remainder === 0 || remainder === SAMPLE_RATE/2};
}
export function sample(frequency,index) { return Math.sin(2*Math.PI*frequency*index/SAMPLE_RATE); }
export function initDemo(document) {
  const select=document.querySelector('#frequency');
  function update() {
    const frequency=Number(select.value), result=alias(frequency);
    const phase=result.sign < 0 ? 'con signo invertido' : 'sin invertir el signo';
    const note=result.degenerate ? ' Con fase cero, las muestras son cero salvo redondeo; esta frecuencia no se identifica de forma única.' : '';
    document.querySelector('#summary').textContent=`Frecuencia equivalente: ${result.frequency} Hz ${phase}.${note}`;
    const curve=(f,sign)=>Array.from({length:201},(_,i)=>{
      const t=i/200/1000; return `${40+400*i/200},${120-75*sign*Math.sin(2*Math.PI*f*t)}`;
    }).join(' ');
    document.querySelector('#original').setAttribute('points',curve(frequency,1));
    document.querySelector('#equivalent').setAttribute('points',curve(result.frequency,result.sign));
    document.querySelector('#samples').innerHTML=Array.from({length:9},(_,n)=>{
      const y=120-75*sample(frequency,n); return `<circle cx="${40+50*n}" cy="${y}" r="4" fill="white"/>`;
    }).join('');
    document.querySelector('#rows').innerHTML=Array.from({length:9},(_,n)=>{
      const value=sample(frequency,n); return `<tr><th scope="row">${n}</th><td>${(n/8).toFixed(3)}</td><td>${(Math.abs(value)<1e-12?0:value).toFixed(3)}</td></tr>`;
    }).join('');
  }
  select.addEventListener('change',update); update();
}
