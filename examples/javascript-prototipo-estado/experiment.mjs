export function experiment() {
  class Shared {}
  Shared.prototype.lines = [];
  const a = new Shared();
  const b = new Shared();
  a.lines.push('libro');
  const shared = { ownBefore: Object.hasOwn(a, 'lines'), sameArray: a.lines === b.lines, second: [...b.lines] };
  a.lines = ['bolígrafo'];
  const shadow = { ownAfter: Object.hasOwn(a, 'lines'), first: [...a.lines], second: [...b.lines] };

  class Separate {
    constructor() { this.lines = []; }
    add(line) { this.lines.push(line); }
  }
  const x = new Separate();
  const y = new Separate();
  x.add('libro');
  const separate = { first: [...x.lines], second: [...y.lines], sameArray: x.lines === y.lines, sameMethod: x.add === y.add };

  let calls = 0;
  let receiver;
  const proto = { set lines(value) { calls++; receiver = this; } };
  const instance = Object.create(proto);
  instance.lines = [];
  const accessor = { calls, receiverIsInstance: receiver === instance, ownLines: Object.hasOwn(instance, 'lines') };
  const fixedProto = Object.defineProperty({}, 'lines', { value: 1, writable: false });
  const fixed = Object.create(fixedProto);
  let throws = false;
  try { fixed.lines = 2; } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throws = true;
  }
  const readonly = { throws, ownLines: Object.hasOwn(fixed, 'lines'), value: fixed.lines };
  return { shared, shadow, separate, accessor, readonly };
}
