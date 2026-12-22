import { rankings, judgments, evaluate } from './model.mjs';
const phase = document.querySelector('#phase');
const result = document.querySelector('#result');
const pct = n => `${(n * 100).toFixed(1)} %`;
const render = () => {
  result.textContent = ['A', 'B'].map(system => {
    const r = evaluate(rankings[system], judgments[phase.value], 3);
    return `${system}: ${r.judged}/3 juzgados; precisión si lo no juzgado es irrelevante: ${pct(r.pessimistic)}; rango compatible: ${pct(r.pessimistic)}–${pct(r.optimistic)}.`;
  }).join('\n');
};
phase.addEventListener('change', render);
render();
