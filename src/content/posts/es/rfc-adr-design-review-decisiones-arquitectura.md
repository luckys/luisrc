---
id: "P171-ARCH-REVIEW"
title: "RFC, ADR y design reviews: cómo tomar decisiones de arquitectura revisables"
published: "2026-12-09T13:00:00Z"
locale: "es"
translationKey: "rfc-adr-design-review-architecture-decisions"
slug: "rfc-adr-design-review-decisiones-arquitectura"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P047", "P168-PRODUCT-PROBLEM"]
description: "Compara alternativas, registra una decisión y prepara una revisión técnica con un caso práctico."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["arquitectura", "decisiones", "rfc", "adr", "liderazgo-tecnico"]
---

«Usemos Temporal para los informes en segundo plano». La propuesta puede ser buena, pero quien la revisa necesita saber algo más: qué problema resuelve, qué requisitos tenemos y por qué no bastaría una cola que el equipo ya conoce.

Un documento de diseño puede hacer visible ese razonamiento antes de que la implementación lo convierta en un hecho consumado. Un registro de decisión conserva después el contexto y las consecuencias. Vamos a usar un servicio ficticio para practicar ambos, sin presentar una preferencia como una conclusión universal.

## RFC, ADR y revisión cumplen funciones distintas

En muchos equipos, un **RFC** (*Request for Comments*) es una propuesta abierta a comentarios. Describe el problema, los requisitos, las alternativas y una recomendación, con las preguntas que necesitan respuesta. El formato y el proceso varían entre organizaciones; aquí usamos el término para una propuesta interna, no para un estándar de Internet.

Un **ADR** (*Architectural Decision Record*) deja constancia de una decisión concreta, su contexto y sus consecuencias. Puede estar propuesto, aceptado, sustituido o tener otro estado que el equipo defina. Si la decisión cambia, un nuevo registro enlazado ayuda a entender la evolución. La [guía de ADR](https://adr.github.io/adr-templates/) recoge estructuras habituales. También vimos cómo registrar evidencia en la [entrega dedicada a decisiones de arquitectura](/posts/adr-decisiones-arquitectura-evidencia).

La **design review** es la conversación en la que personas con perspectivas relevantes examinan la propuesta. Puede ser asíncrona o incluir una reunión; lo esencial es que haya tiempo para revisar, responder a las preguntas y dejar constancia de los acuerdos y desacuerdos.

```text
problema y restricciones → RFC con alternativas → revisión → decisión registrada
                                      ↑                         │
                                      └── nueva evidencia ──────┘
```

## Qué información necesita quien revisa

Un RFC útil empieza por el problema y el resultado esperado. Después separa hechos comprobados de hipótesis, define el alcance y presenta criterios con los que comparar opciones. Una lista de requisitos sin prioridades puede ocultar que algunos son imprescindibles y otros solo deseables.

La comparación debe incluir también la opción de no cambiar o mejorar lo existente. Para cada alternativa conviene indicar qué gana el equipo, qué tendría que construir u operar, qué riesgos asume y qué datos faltan. Si se recomienda una opción, explica qué evidencia podría hacer cambiar de opinión.

El plan de migración merece espacio propio. Una solución puede funcionar bien para trabajos nuevos y, sin embargo, dejar sin atender los que estaban en curso. El rollback también necesita describir qué ocurre con los datos y efectos externos; revertir una versión de código no deshace automáticamente una operación ya ejecutada.

## Caso práctico: informes en segundo plano

Imaginemos un servicio que genera informes dentro de una petición HTTP. Si el proceso termina durante la generación, la operación se interrumpe y el usuario desconoce si hay un resultado disponible. Queremos aceptar la solicitud, procesarla en segundo plano y permitir consultar su estado.

El [RFC completo del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/architecture-review/RFC.md) plantea, entre otros, estos requisitos **hipotéticos**:

- Cada solicitud aceptada tiene un identificador estable y un estado consultable.
- Los trabajos pueden durar hasta 20 minutos y deben recuperarse o reiniciarse de forma segura tras una caída.
- Los reintentos son acotados; los fallos finales quedan visibles para operaciones.
- Las escrituras y llamadas externas necesitan idempotencia o reconciliación.

El documento también propone un objetivo de tiempo de finalización, pero pide acordar su denominador, medir una línea base y comprobar si es viable. No se nos han proporcionado requisitos operativos ni mediciones de una organización real; no debemos inventarlos y presentarlos como hechos.

## Comparar BullMQ y Temporal con los mismos criterios

| Pregunta | BullMQ con Redis | Temporal |
| --- | --- | --- |
| ¿Cómo se modela el trabajo? | Jobs y workers; también admite dependencias mediante flows. | Workflows, activities e historial de ejecución. |
| ¿Qué ocurre con fallos? | Permite configurar reintentos; hay que diseñar recuperación, persistencia y estado de negocio. | Puede reconstruir el estado del workflow y reintentar activities según su política. |
| ¿Qué debe cuidar el equipo? | Operación del backend, estado de negocio, observabilidad y efectos repetidos. | Servicio e historial, determinismo y evolución de workflows, además de efectos repetidos. |

BullMQ documenta [reintentos](https://docs.bullmq.io/guide/retrying-failing-jobs) y [flows](https://docs.bullmq.io/guide/flows/); Temporal explica la [ejecución durable](https://docs.temporal.io/durable-execution). Son abstracciones diferentes, no una clasificación de «herramienta simple» frente a «herramienta siempre superior».

En ambos casos una llamada externa puede haber producido un efecto antes de que el worker se entere del resultado. Reintentar exige una operación idempotente o un procedimiento de conciliación. Temporal recomienda diseñar sus [activities](https://docs.temporal.io/activities) con esa posibilidad en mente; BullMQ también recomienda [jobs idempotentes](https://docs.bullmq.io/patterns/idempotent-jobs).

Para el caso ficticio, el RFC propone **evaluar primero BullMQ** en una prueba de concepto acotada. Es una hipótesis de trabajo, no una decisión de producción. Si el proceso evoluciona hacia múltiples pasos y esperas largas, o si mantener el estado propio resulta costoso, habría motivos para comparar Temporal con los mismos escenarios.

## Diseñar pruebas que puedan cambiar la decisión

Una tabla de características ayuda a formular preguntas, pero no demuestra que una opción cumpla los requisitos. El RFC propone, entre otras, estas pruebas:

1. Terminar un worker después de escribir el resultado y antes de reconocer el trabajo. Comprobar que el reintento no duplica el efecto.
2. Interrumpir el backend bajo una carga definida y contrastar solicitudes aceptadas con trabajos recuperados. Acordar previamente los objetivos de pérdida de datos y recuperación.
3. Simular errores temporales y permanentes para comprobar límites de reintento, backoff y visibilidad del fallo.
4. Medir tiempo de extremo a extremo, edad de cola, recursos y coste con cargas representativas.
5. Desplegar una nueva versión con trabajos pendientes y ensayar cómo volver atrás sin abandonarlos.

Estas son **pruebas propuestas**, no resultados ejecutados. La conclusión solo puede actualizarse cuando se conozcan el entorno, los criterios acordados y la evidencia obtenida. No hay aquí un benchmark de ambas herramientas ni una afirmación de que alguna cumpla el objetivo.

### Revisar los huecos entre aceptación, cola y efecto externo

La migración se vuelve más concreta si examinamos dónde puede detenerse el proceso. El [plan del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/architecture-review/MIGRATION.md) propone una matriz para discutir estas situaciones:

| Interrupción | Pregunta para la revisión |
| --- | --- |
| Tras registrar la solicitud, antes de publicarla en la cola | ¿Cómo se recupera una petición que el cliente ya recibió como aceptada? |
| Tras publicar, antes de registrar que se publicó | ¿Qué ocurre si el publicador vuelve a enviar el mismo trabajo? |
| Tras un efecto externo, antes de guardar su resultado | ¿Cómo se evita repetirlo o se reconcilia el resultado incierto? |
| Durante el rollback | ¿Quién procesa o concilia los trabajos ya aceptados por el camino nuevo? |

Una alternativa para estudiar es guardar la solicitud y una **intención de encolado** en la misma transacción de una base de datos, y publicar después las intenciones pendientes. Eso reduce un hueco de coordinación solo si esa transacción y su recuperación funcionan como se ha supuesto; además, el publicador puede repetir envíos y los efectos externos siguen necesitando idempotencia o reconciliación. Es una propuesta para la prueba de concepto, no una garantía de ejecución exactamente una vez.

El plan también separa dos plazos que podrían confundirse: un límite operativo hipotético de `20 minutos` por trabajo y un objetivo de que el `95 %` termine antes de `15 minutos`. Una tarea terminada en 18 minutos puede respetar el primero e incumplir el segundo. Para calcular la proporción hay que esperar a que madure la ventana de cada solicitud y decidir cómo tratar cancelaciones, fallos y solicitudes aún pendientes. El documento deja la política de cancelación abierta y no atribuye a ninguna herramienta un cumplimiento que todavía no se ha medido.

## Cómo hacer una revisión que aporte información

Comparte el documento antes de la reunión e invita a quienes conocen las restricciones: desarrollo, operación, seguridad y producto, según el alcance. Pide comentarios concretos: «¿Qué ocurre si el proveedor confirma el efecto y se pierde la respuesta?» ayuda más que «esta opción no escala» sin explicar la preocupación.

Distingue una pregunta abierta de un bloqueo y una preferencia de un requisito. Quien propone el diseño debe responder en el documento o enlazar la resolución, no limitarse a cerrar comentarios. Si no hay acuerdo, registra las alternativas, la persona responsable de decidir y la información que falta.

La revisión no necesita convertirse en un trámite largo para cada cambio. Ajusta su profundidad al coste de equivocarse y a la dificultad de revertir la decisión. Una modificación local puede necesitar una conversación breve; una migración de estado y efectos externos merece más atención.

## Del RFC al ADR y al seguimiento

El [ADR de ejemplo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/architecture-review/ADR.md) registra la propuesta de evaluar BullMQ, sus consecuencias y las condiciones para revisarla. Su estado es **propuesto**: no existe una aprobación humana ni un despliegue detrás del documento.

Una vez terminada la prueba, el equipo podría registrar una decisión aceptada o sustituir la propuesta por otra, enlazando resultados y desacuerdos relevantes. También debe asignar responsables a las acciones pendientes y comprobar después si las hipótesis se cumplen en operación.

El valor de estos documentos está en que otra persona pueda reconstruir por qué se eligió una opción y qué tendría que cambiar para revisarla. No hace falta una plantilla extensa para cada decisión; sí un rastro proporcionado al impacto y a la incertidumbre.
