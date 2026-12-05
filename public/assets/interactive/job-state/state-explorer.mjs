// Browser illustration of the documented job rules; no worker or persistence.
const rules={queued:{start:'running',cancel:'cancelled'},running:{succeed:'succeeded',fail:'failed'},succeeded:{succeed:'succeeded'},failed:{fail:'failed'},cancelled:{cancel:'cancelled'}};
export function apply(state, version, command) {
  if (!Object.hasOwn(rules,state) || !Object.hasOwn(rules[state],command)) return {state,version,accepted:false};
  const next=rules[state][command];
  return {state:next,version:version+(next===state ? 0 : 1),accepted:true};
}
