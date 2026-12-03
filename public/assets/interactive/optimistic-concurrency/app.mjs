import { begin, receive, visible } from './model.mjs';
const order = document.querySelector('#order');
const next = document.querySelector('#next');
const reset = document.querySelector('#reset');
let state; let step;
const snapshots = {
  a: { value: 1, version: 1, appliedIds: ['a'] },
  b: { value: 2, version: 2, appliedIds: ['a', 'b'] },
};
function render(message) {
  document.querySelector('#status').textContent = message;
  document.querySelector('#confirmed').textContent = state.value;
  document.querySelector('#version').textContent = state.version;
  document.querySelector('#pending').textContent = state.pending.map(op => op.id.toUpperCase()).join(', ') || 'Ninguna';
  document.querySelector('#visible').textContent = visible(state);
}
function start() {
  state = { value: 0, version: 0, pending: [] }; step = 0;
  order.disabled = false; next.disabled = false;
  render('Sin operaciones pendientes.');
}
next.addEventListener('click', () => {
  if (step === 0) {
    state = begin(begin(state, 'a', 1), 'b', 1);
    order.disabled = true;
    render('A y B están pendientes: cada una suma uno.');
  } else {
    const sequence = order.value === 'latest' ? ['b', 'a'] : ['a', 'b'];
    const id = sequence[step - 1];
    const oldVersion = state.version;
    state = receive(state, snapshots[id]);
    render(snapshots[id].version <= oldVersion
      ? `Llega ${id.toUpperCase()}, pero su versión es antigua y se ignora.`
      : `Llega ${id.toUpperCase()}: se acepta la versión ${state.version} y se retiran los IDs incluidos.`);
    if (step === 2) next.disabled = true;
  }
  step++;
});
reset.addEventListener('click', start);
start();
