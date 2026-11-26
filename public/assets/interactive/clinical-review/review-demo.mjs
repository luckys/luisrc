// Fictional review exercise, not a clinical record or an audit service.
export const CASES = Object.freeze([
  Object.freeze({id: 'negation', title: 'Negación', source: 'La persona niega fiebre hoy.',
    field: 'Afirmación sobre fiebre', proposed: 'affirmed', choices: Object.freeze(['affirmed', 'negated', 'possible'])}),
  Object.freeze({id: 'unit', title: 'Unidad', source: 'Resultado ficticio: 5.4 mmol/L.',
    field: 'Unidad propuesta', proposed: 'mg/dL', choices: Object.freeze(['mg/dL', 'mmol/L'])}),
]);

export function createReview() {
  const log = [];
  return {
    decide(caseId, action, corrected) {
      const item = CASES.find(entry => entry.id === caseId);
      if (!item || !['confirm', 'correct', 'abstain'].includes(action)) throw new Error('invalid decision');
      if (action === 'correct' && (!item.choices.includes(corrected) || corrected === item.proposed)) {
        throw new Error('choose a different allowed value');
      }
      const after = action === 'abstain' ? null : action === 'correct' ? corrected : item.proposed;
      log.push({caseId, action, before: item.proposed, after});
    },
    events() { return log.map(event => ({...event})); },
  };
}
