import { simulate } from './model.mjs';
const cases = {
  idle: [{ at: 5, type: 'user' }, { at: 6, type: 'user' }],
  busy: [3, 7, 11, 12].map(at => ({ at, type: 'user' })),
  background: [{ at: 4, type: 'background' }, { at: 6, type: 'user' }],
};
const scenario = document.querySelector('#scenario');
const background = document.querySelector('#background');
function render() {
  document.querySelector('#result').textContent = JSON.stringify(simulate(cases[scenario.value], background.value === 'true'), null, 2);
}
scenario.addEventListener('change', render);
background.addEventListener('change', render);
render();
