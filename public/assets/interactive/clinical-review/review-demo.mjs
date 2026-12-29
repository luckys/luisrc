// Fictional review exercise, not a clinical record or an audit service.
export const CASES = Object.freeze([
  Object.freeze({id: 'negation', title: 'Negación', source: 'La persona niega fiebre hoy.',
    field: 'Afirmación sobre fiebre', proposed: 'affirmed', choices: Object.freeze(['affirmed', 'negated', 'possible'])}),
  Object.freeze({id: 'unit', title: 'Unidad', source: 'Resultado ficticio: 5.4 mmol/L.',
    field: 'Unidad propuesta', proposed: 'mg/dL', choices: Object.freeze(['mg/dL', 'mmol/L'])}),
  Object.freeze({id: 'omission', title: 'Mención omitida', source: 'La persona niega fiebre y refiere tos.',
    field: 'Afirmación sobre tos', proposed: null, choices: Object.freeze(['affirmed', 'negated', 'possible'])}),
]);

export function createReview() {
  const log = [];
  return {
    decide(caseId, action, corrected) {
      const item = CASES.find(entry => entry.id === caseId);
      if (!item || !['confirm', 'correct', 'add', 'abstain'].includes(action)) throw new Error('invalid decision');
      if ((action === 'add' && item.proposed !== null) ||
          (['confirm', 'correct'].includes(action) && item.proposed === null)) throw new Error('action unavailable');
      if (action === 'correct' && (!item.choices.includes(corrected) || corrected === item.proposed)) {
        throw new Error('choose a different allowed value');
      }
      if (action === 'add' && !item.choices.includes(corrected)) throw new Error('choose an allowed value');
      const after = action === 'abstain' ? null : ['correct', 'add'].includes(action) ? corrected : item.proposed;
      log.push({caseId, action, before: item.proposed, after});
    },
    events() { return log.map(event => ({...event})); },
  };
}
