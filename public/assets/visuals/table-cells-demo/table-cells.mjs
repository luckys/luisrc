function validBox(box) {
  return Array.isArray(box) && box.length === 4 && box.every(Number.isFinite)
    && box[2] > box[0] && box[3] > box[1];
}
function validate(items, isWord) {
  const ids = new Set();
  if (!Array.isArray(items)) throw new TypeError('expected an array');
  for (const item of items) {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)
        || !validBox(item.bbox) || (isWord && (typeof item.text !== 'string' || !item.text.trim()))) {
      throw new TypeError('invalid item or duplicate id');
    }
    ids.add(item.id);
  }
}

export function assignWordsToCells(cells, words) {
  validate(cells, false); validate(words, true);
  const result = cells.map(cell => ({id:cell.id, words:[]})), unassigned = [];
  for (const word of words) {
    const [x1,y1,x2,y2] = word.bbox;
    const matches = cells.map((cell,i) => ({cell,i})).filter(({cell}) =>
      x1 >= cell.bbox[0] && y1 >= cell.bbox[1] && x2 <= cell.bbox[2] && y2 <= cell.bbox[3]);
    if (matches.length === 1) result[matches[0].i].words.push({...word,bbox:[...word.bbox]});
    else unassigned.push({id:word.id,reason:matches.length ? 'ambiguous' : 'outside_or_crosses'});
  }
  for (const cell of result) cell.words.sort((a,b) => a.bbox[1]-b.bbox[1] || a.bbox[0]-b.bbox[0]);
  return {cells:result,unassigned};
}
