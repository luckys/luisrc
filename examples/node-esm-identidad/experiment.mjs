const aUrl = new URL('./component.mjs?variant=a', import.meta.url);
const bUrl = new URL('./component.mjs?variant=b', import.meta.url);
const a = await import(aUrl.href);
const sameA = await import(aUrl.href);
const b = await import(bUrl.href);
a.add();
const ticket = new a.Ticket();
console.log(JSON.stringify({
  node: process.version,
  aAgainSameNamespace: a === sameA,
  aAndBDifferentNamespace: a !== b,
  counters: { a: a.read(), sameA: sameA.read(), b: b.read() },
  ticketInstanceOfA: ticket instanceof a.Ticket,
  ticketInstanceOfB: ticket instanceof b.Ticket,
  sameRegistry: a.registry === b.registry,
  registrations: [...a.registry],
}, null, 2));
