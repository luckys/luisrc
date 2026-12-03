// Same per-second ordering as capacity.py; fixed worker removal at second 150.
export function simulate(delay) {
  if (!Number.isInteger(delay) || delay < 0 || delay > 90) throw new RangeError('delay must be an integer from 0 to 90');
  let queue=0, completed=0, rejected=0, workerSeconds=0, arrivalsTotal=0;
  const rows=[];
  for(let second=0; second<180; second++) {
    const arrivals = second>=60 && second<120 ? 200 : 60;
    const workers = second>=60+delay && second<150 ? 4 : 2;
    const available=queue+arrivals;
    const served=Math.min(available,workers*50);
    const after=available-served;
    queue=Math.min(after,1000);
    const lost=after-queue;
    arrivalsTotal+=arrivals; completed+=served; rejected+=lost; workerSeconds+=workers;
    rows.push({second,queue,rejected:lost,workers});
  }
  return {rows,arrivals:arrivalsTotal,completed,rejected,remaining:queue,workerSeconds};
}
