---
id: P071-SELECCION
title: 'Seleccionar todas las filas: filtro vivo, snapshot y permisos'
published: 2026-10-17T05:04:30Z
locale: es
translationKey: bulk-selection-snapshot-live
slug: seleccion-masiva-filtros-snapshot-permisos
draft: true
status: draft
level: intermedio
prerequisites: [P071]
description: 'Compara dos significados de selección masiva cuando los datos cambian y descubre por qué confirmar una selección no sustituye a la autorización.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, tablas, autorizacion, sistemas-distribuidos]
---

Seleccionas todas las entregas pendientes, excluyes una y preparas una acción. Antes de confirmarla, otra persona marca una entrega como completada y llegan dos nuevas. ¿La acción debe incluir las nuevas? ¿Debe seguir intentando actuar sobre la que ya cambió?

En el [artículo sobre tablas grandes](/posts/tablas-grandes-paginacion-virtualizacion-seleccion) vimos cómo representar una selección mediante un filtro y excepciones. Eso ahorra enviar miles de IDs al navegador, pero todavía no define **cuándo** se decide qué filas forman parte del conjunto.

## Dos contratos para «todas las coincidencias»

Podemos ofrecer al menos dos comportamientos, siempre que la interfaz lo explique antes de confirmar:

| Contrato | Cuándo se decide el conjunto | Consecuencia |
| --- | --- | --- |
| **Conjunto congelado** | Al crear la selección se guardan los identificadores coincidentes. | Una fila nueva no entra automáticamente. Una fila seleccionada puede cambiar o desaparecer antes de actuar. |
| **Filtro vivo** | El filtro y las exclusiones se evalúan más tarde, por ejemplo al iniciar el trabajo. | Puede incluir filas nuevas y dejar fuera otras que ya no coinciden. La cantidad puede diferir de la mostrada al seleccionar. |

Ninguno de los dos contratos concede permisos por sí mismo. La acción debe comprobar si la persona puede realizarla y si cada registro sigue cumpliendo las condiciones de negocio aplicables.

<img src="/assets/visuals/bulk-selection/selection.svg" alt="Una selección congelada copia los identificadores iniciales; el filtro vivo se evalúa al preparar la acción. En ambos se revisan permisos y condiciones actuales." width="900" height="470" loading="lazy" style="width:100%;height:auto" />

[Prueba la simulación](/assets/interactive/bulk-selection/index.html). Al principio A y B están pendientes, pero B queda excluida. Después A pasa a entregada, C pasa a pendiente y aparece D sin permiso. La selección congelada mantiene A como candidata, aunque ahora se omite por su estado; el filtro vivo encuentra C y D, y la vista previa omite D por falta de permiso.

## Congelar los IDs no congela el mundo

En un sistema real, una selección congelada podría guardarse en el servidor asociada a la persona, el alcance autorizado y una fecha de expiración. Si el conjunto es grande, guardar IDs tiene costes de almacenamiento y limpieza. Otra estrategia basada en versiones o datos históricos requiere que esos datos permitan reconstruir el conjunto con la precisión prometida.

El snapshot de **pertenencia** responde a «qué filas se seleccionaron». No garantiza que sigan existiendo, que conserven el mismo estado o que la persona conserve permisos. En nuestro ejemplo, A estaba pendiente al seleccionar, pero la política ficticia solo permite actuar sobre entregas pendientes en el momento de la vista previa, así que se omite.

No hay una regla universal que obligue a volver a aplicar el filtro original para todas las acciones. Depende de la operación: editar una etiqueta y despachar una entrega pueden necesitar condiciones diferentes. Esas reglas deben estar definidas y comprobadas cerca de la acción.

Tampoco confundamos este concepto de producto con mantener una transacción de base de datos abierta durante toda la interacción. PostgreSQL ofrece distintos [niveles de aislamiento y snapshots de lectura](https://www.postgresql.org/docs/18/transaction-iso.html), pero elegir uno no resuelve por sí solo la duración de una selección de usuario, su autorización o la ejecución posterior de un trabajo.

## Un filtro vivo necesita un momento de corte

Con un filtro vivo, «todas las pendientes» puede significar las pendientes **al comenzar el trabajo**. Si el proceso recorre muchas páginas durante minutos, hay que definir si el conjunto se fija en ese momento o si cada página consulta de nuevo. Esta última opción puede incorporar cambios durante el recorrido y exigir reglas para evitar omisiones o repeticiones.

El laboratorio evalúa el filtro una vez por llamada sobre una lista estable en memoria. No demuestra qué ocurriría con paginación concurrente. En producción, el contrato debería explicar el corte, el orden, la estrategia de procesamiento y cómo se informa de cambios entre la selección y la ejecución.

Las exclusiones también necesitan alcance. Una lista de excepciones ligada a un filtro antiguo no debería aplicarse silenciosamente a otro filtro. El ejemplo copia las excepciones en el momento de crear la selección viva; no implementa filtros arbitrarios ni su serialización.

## Comprobar autorización al actuar

La interfaz no es una frontera de seguridad. Una persona puede modificar los IDs, el filtro o las excepciones que envía. El servidor debe autenticar, autorizar la acción y aplicar la política pertinente a cada objeto al que accede. [OWASP describe este riesgo como Broken Object Level Authorization](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/).

Una selección congelada creada cuando alguien tenía acceso no debería servir como permiso permanente si ese acceso se revoca. En el laboratorio, la prueba de revocación crea la selección con permiso para A y B, retira el permiso de A y verifica que la vista previa solo considera elegible B.

Archivo: `packages/bulk-selection/selection.mjs`, parte de la vista previa:

```javascript
for (const id of candidates) {
  const row = byId.get(id);
  if (!row || !allowedIds.has(id) || row.status !== 'pending') skipped++;
  else eligible.push(id);
}
```

La función completa elige antes los candidatos según el contrato. Esta lista de IDs permitidos es un **fixture didáctico**, no un sistema de identidad ni una implementación segura. Una comprobación previa tampoco evita por sí sola que permisos o estado cambien antes de la escritura: la aplicación real debe proteger la transición con el mecanismo de concurrencia apropiado.

El resultado necesita una política de privacidad. Incluso decir que se omitió un registro puede revelar su existencia si quien consulta no debería conocerlo. La demo muestra nombres y recuentos ficticios para explicar el flujo; una API real debe decidir qué información puede devolver.

## Confirmación, resultados parciales y reintentos

Antes de lanzar una acción, mostraría el filtro, las exclusiones, el momento de corte y una estimación o cantidad confirmada, según lo que el sistema pueda garantizar. Para acciones sensibles, explicaría que algunos elementos pueden omitirse si cambian las condiciones o los permisos.

Un trabajo masivo también necesita definir si puede completar unas filas y fallar en otras, cómo se consulta su progreso y qué ocurre al reintentarlo. No supongas que volver a enviar la petición sea seguro: una operación no idempotente puede repetirse. El [artículo sobre idempotencia](/posts/idempotencia-api-claves-efectos) desarrolla ese contrato.

Nuestro ejemplo termina en una **vista previa**. No procesa entregas, crea trabajos, persiste resultados ni demuestra idempotencia.

## Ejecutar el laboratorio

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/bulk-selection) contiene el modelo, la simulación y las pruebas. Con Node.js 24 o superior, desde su raíz:

```bash
node --test packages/bulk-selection/tests/*.test.mjs
```

Pasan cinco pruebas de modelo: ambos contratos, permiso revocado, registro eliminado y copia de exclusiones. Una prueba adicional recorre el visor en Chromium. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/bulk-selection/README.md) documenta las versiones, los comandos y los límites. No hay base de datos, peticiones HTTP de negocio ni concurrencia real.

## Ejercicio: añadir una revocación

En la simulación, retira el permiso de C después de que pase a pendiente. El filtro vivo seguirá encontrándola como candidata, pero la vista previa no debe mostrarla como elegible. Añade una prueba que compare los resultados antes y después y explica qué información de las omisiones devolverías a una persona que no puede ver C.

La siguiente entrega trata de [extraer componentes y definir sus contratos](/posts/componentes-design-system-contratos-estados), sin ocultar las decisiones de producto que acabamos de describir.

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [OWASP API Security Top 10: autorización a nivel de objeto](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/).
- [PostgreSQL: aislamiento de transacciones](https://www.postgresql.org/docs/18/transaction-iso.html).
- [WAI: patrón de tabla](https://www.w3.org/WAI/ARIA/apg/patterns/table/).
