export function getBin(report, condition, index) {
  if (!report || !report.conditions || !Object.hasOwn(report.conditions,condition) || !Number.isInteger(index) || index<0 || index>9) throw new TypeError('condición o intervalo inválido');
  return report.conditions[condition].bins.find(row=>row.bin===index) ?? null;
}
export function initDemo(document, report) {
  const condition=document.querySelector('#condition'), bin=document.querySelector('#bin');
  const svgNS='http://www.w3.org/2000/svg';
  function update() {
    const selected=Number(bin.value), rows=report.conditions[condition.value].bins;
    const row=getBin(report,condition.value,selected);
    document.querySelector('#summary').textContent=row
      ? `Intervalo ${selected}: ${row.count} píxeles; puntuación media ${row.meanScore.toFixed(3)}; proporción positiva ${row.positiveRate.toFixed(3)}.`
      : `El intervalo ${selected} no contiene píxeles.`;
    const points=document.querySelector('#points'); points.replaceChildren();
    for (const item of rows) {
      const point=document.createElementNS(svgNS,'circle');
      point.setAttribute('cx',String(50+340*item.meanScore));
      point.setAttribute('cy',String(220-180*item.positiveRate));
      point.setAttribute('r',item.bin===selected?'7':'4');
      point.setAttribute('fill',item.bin===selected?'#fb923c':'#5eead4');
      points.append(point);
    }
    document.querySelector('#rows').innerHTML=rows.map(item=>`<tr><th scope="row">${item.bin}</th><td>${item.count}</td><td>${item.meanScore.toFixed(3)}</td><td>${item.positiveRate.toFixed(3)}</td></tr>`).join('');
  }
  condition.addEventListener('change',update); bin.addEventListener('change',update); update();
}
