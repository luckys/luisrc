import {canonicalText} from './evaluation.mjs';

export function wordErrorRate(reference, observed) {
  if (typeof reference !== 'string' || typeof observed !== 'string') throw new TypeError('expected text');
  const normalizedReference = canonicalText(reference), normalizedObserved = canonicalText(observed);
  if (!normalizedReference) throw new Error('Referencia vacía');
  const a = normalizedReference.split(' '), b = normalizedObserved ? normalizedObserved.split(' ') : [];
  let previous = Array.from({length:b.length+1}, (_,i) => i);
  for (let i=1; i<=a.length; i++) {
    const current=[i];
    for (let j=1; j<=b.length; j++) current[j]=Math.min(previous[j]+1,current[j-1]+1,previous[j-1]+(a[i-1]===b[j-1]?0:1));
    previous=current;
  }
  return {edits:previous[b.length],referenceWords:a.length,rate:previous[b.length]/a.length};
}

export function fieldAccuracy(reference, observed) {
  if (!reference || !observed || typeof reference !== 'object' || typeof observed !== 'object'
      || Array.isArray(reference) || Array.isArray(observed) || !Object.keys(reference).length) throw new TypeError('expected field records');
  const fields = Object.entries(reference).map(([key, expected]) => {
    if (typeof expected !== 'string') throw new TypeError('reference must be text');
    if (!Object.hasOwn(observed,key)) return {key, expected, observed:null, status:'missing'};
    if (typeof observed[key] !== 'string') throw new TypeError('observed value must be text');
    return {key,expected,observed:observed[key],status:canonicalText(expected)===canonicalText(observed[key])?'correct':'incorrect'};
  });
  return {fields,accuracy:fields.filter(field=>field.status==='correct').length/fields.length};
}
