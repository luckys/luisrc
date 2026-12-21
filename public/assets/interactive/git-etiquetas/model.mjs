export const stages = [
  { title: '1. Etiquetas locales', local: 'v-light → commit A; v1.0.0 → tag → A', remote: 'Todavía no existen etiquetas en el remoto.', note: 'Ambos nombres apuntan al mismo commit, pero solo la anotada tiene objeto tag.' },
  { title: '2. Push de la rama', local: 'main → A; las dos etiquetas siguen locales', remote: 'main → A; sin etiquetas', note: 'En el laboratorio, el push explícito de main no envía etiquetas.' },
  { title: '3. Push de la etiqueta', local: 'v1.0.0 → tag → A', remote: 'v1.0.0 → tag → A', note: 'El refspec explícito publica esa etiqueta anotada.' },
  { title: '4. Etiqueta movida localmente', local: 'v1.0.0 → tag nuevo → B', remote: 'v1.0.0 → tag original → A', note: 'El push sin forzar se rechaza; los dos repositorios conservan destinos distintos.' },
];
