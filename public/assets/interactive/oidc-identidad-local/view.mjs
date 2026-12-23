const descriptions = [
  'Se crea una cuenta para la primera pareja emisor y sujeto.',
  'La pareja no cambia: se conserva la misma cuenta aunque cambie el correo.',
  'Otro emisor forma una identidad distinta; el correo coincidente no la vincula.',
  'Otro sujeto también forma una identidad distinta aunque el correo coincida.',
];
const select = document.querySelector('#step');
const output = document.querySelector('#result');
try {
  const response = await fetch('./results.json');
  if (!response.ok) throw new Error('missing data');
  const results = await response.json();
  const render = () => {
    const index = Number(select.value);
    document.querySelector('#explanation').textContent = descriptions[index];
    output.textContent = JSON.stringify(results[index], null, 2);
  };
  select.addEventListener('change', render);
  render();
} catch { output.textContent = 'No se pudieron cargar los resultados archivados.'; }
