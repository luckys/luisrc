export const scenarioLabels = Object.freeze({
  commonjs: 'Entrada CommonJS directa', esm_entry: 'Entrada ESM directa',
  esm_with_tla: 'ESM directo con top-level await', esm_dynamic: 'Importación dinámica de ESM',
  esm_preload: 'ESM directo con precarga vacía',
});
const groups = new Set(['entry','inside-promise','callback']);
const tasks = new Set(['nextTick','microtask','promise']);
export function selectTrace(capture, version, scenario) {
  if (!capture || !Array.isArray(capture.versions) || !Object.hasOwn(scenarioLabels,scenario)) throw new RangeError('invalid capture or scenario');
  const matched=capture.versions.filter(row=>row.runtime?.node===version);
  if(matched.length!==1)throw new RangeError('missing or duplicate version');
  const row=matched[0], events=row.scenarios?.[scenario];
  if(!Array.isArray(events)||events.length!==9||new Set(events).size!==9)throw new RangeError('invalid trace');
  const steps=events.map((event,index)=>{
    if(typeof event!=='string')throw new RangeError('invalid event');
    const [group,task,...extra]=event.split(':');
    if(extra.length||!groups.has(group)||!tasks.has(task))throw new RangeError('invalid event');
    return {position:index+1,group,task};
  });
  return {runtime:row.runtime,steps,entryOrder:steps.filter(step=>step.group==='entry').map(step=>step.task)};
}
