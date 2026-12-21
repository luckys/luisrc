const group = document.querySelector('#group');
const result = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('No hay datos');
  const data = await response.json();
  const render = () => {
    const r = group.value === 'global' ? data.report.global : data.report.groups[group.value];
    result.textContent = `Referencia: ${r.baseline}/${r.total}. Candidato: ${r.candidate}/${r.total}. Puerta de esta métrica: ${r.passes ? 'pasa' : 'no pasa'}. Decisión completa: ${data.report.decision === 'reject' ? 'rechazar' : data.report.decision}. Python ${data.python}.`;
  };
  group.addEventListener('change', render);
  render();
} catch { result.textContent = 'No se pudieron cargar los resultados.'; }
