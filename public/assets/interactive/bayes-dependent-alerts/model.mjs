export function posterior(prior, sensitivity, falsePositive, coupling) {
  if (![prior, sensitivity, falsePositive, coupling].every(x => Number.isFinite(x) && x >= 0 && x <= 1)) throw new RangeError('invalid probability');
  const both = rate => (1 - coupling) * rate ** 2 + coupling * rate;
  const joint_spam = both(sensitivity), joint_legitimate = both(falsePositive);
  const spamAndBoth = prior * joint_spam, legitimateAndBoth = (1 - prior) * joint_legitimate;
  const evidence = spamAndBoth + legitimateAndBoth;
  if (evidence === 0) throw new RangeError('zero evidence');
  return { joint_spam, joint_legitimate, evidence, posterior: spamAndBoth / evidence };
}
