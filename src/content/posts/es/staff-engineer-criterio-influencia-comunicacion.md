---
id: "P175-STAFF"
title: "Cómo razona y comunica un Staff Engineer: criterio más allá del código"
published: "2026-12-13T13:00:00Z"
locale: "es"
translationKey: "staff-engineer-judgment-influence-communication"
slug: "staff-engineer-criterio-influencia-comunicacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P171-ARCH-REVIEW", "P172-TRADEOFFS", "P174-CASE-STUDY"]
description: "Practica una revisión arquitectónica con intereses contrapuestos, riesgos y decisiones documentadas."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["staff-engineer", "liderazgo-tecnico", "comunicacion", "arquitectura"]
---

Producto quiere entregar una mejora pronto. Operaciones necesita poder recuperar los trabajos si un proceso falla. Seguridad pregunta qué datos quedarán en la cola. Ingeniería propone una herramienta nueva, pero todavía no conoce la carga ni el coste de mantenerla.

Ninguna de esas preocupaciones se resuelve solo con elegir una tecnología. Una persona en un rol Staff puede ayudar a que el grupo entienda el problema, tome una decisión proporcionada y compruebe después sus consecuencias. Las responsabilidades cambian entre organizaciones; el título por sí solo no determina una única forma de trabajar.

## Del problema local al impacto compartido

Un problema que parece pertenecer a un equipo puede afectar a otros: una API cambia el contrato de varios consumidores, una migración exige intervención de operaciones o una decisión sobre datos condiciona la experiencia de soporte. El primer paso es identificar esas dependencias antes de proponer una solución.

La influencia transversal consiste en construir entendimiento y facilitar decisiones entre personas con responsabilidades distintas. No exige autoridad jerárquica sobre todos los equipos, aunque sí necesita patrocinio, acuerdos claros y un mecanismo para resolver desacuerdos cuando corresponda. Escuchar a quienes operan o usan el sistema es parte del trabajo técnico.

En el artículo sobre [puestos de ingeniería](/posts/puestos-it-product-staff-fullstack-engineer) vimos que Staff no significa lo mismo en todas las empresas. Algunos roles se centran en la dirección de un área; otros en problemas complejos o coordinación entre equipos. Estas diferencias importan al evaluar responsabilidades e impacto.

## Estrategia técnica que ayude a decidir

Una estrategia útil conecta una necesidad con un conjunto limitado de decisiones. Por ejemplo: «Reducir la incertidumbre sobre los trabajos aceptados mediante estados consultables y recuperación verificable». Esa dirección orienta el trabajo sin imponer todavía una herramienta concreta.

Después hay que explicitar qué no se hará ahora y qué evidencia podría cambiar la prioridad. En el caso anterior, quizá convenga medir los fallos y aclarar el contrato del proveedor antes de comprometer una migración completa. La estrategia debe ayudar a elegir entre opciones, no ser una lista de tecnologías deseables.

Los **estándares** también necesitan una razón y un ámbito. Un contrato común de eventos puede reducir errores entre equipos; una norma demasiado amplia puede imponer trabajo sin beneficio claro. Conviene acordar quién la mantiene, cómo se solicitan excepciones y cómo se revisa cuando deja de servir.

## Laboratorio: preparar una revisión con intereses distintos

Retomamos el servicio ficticio de informes del [RFC sobre trabajos en segundo plano](/posts/rfc-adr-design-review-decisiones-arquitectura). Allí se propuso evaluar BullMQ en una prueba de concepto, manteniendo Temporal como alternativa. No se ha aprobado ninguna tecnología para producción ni disponemos de mediciones reales.

El [documento de revisión](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/staff-review/REVIEW.md) plantea cuatro perspectivas:

| Perspectiva | Interés que debe tenerse en cuenta | Pregunta pendiente |
| --- | --- | --- |
| Producto | Que las personas conozcan el estado sin retrasar indefinidamente la entrega. | ¿Qué estados y tiempos necesitan ver? |
| Operaciones | Poder recuperar trabajo durante fallos y despliegues. | ¿Cómo se drenan o concilian trabajos pendientes? |
| Seguridad | Proteger informes y datos en la cola. | ¿Qué se almacena, quién accede y durante cuánto tiempo? |
| Ingeniería | Evitar efectos duplicados y complejidad innecesaria. | ¿Qué garantías reales ofrece cada dependencia? |

Estas posiciones son **hipótesis para preparar la conversación**, no opiniones recogidas en entrevistas. Un ejercicio individual puede practicar preguntas y alternativas; no demuestra que varios equipos hayan participado o aceptado una decisión.

```text
intereses → restricciones compartidas → opciones → prueba acotada
                                                  ↓
                           evidencia → decisión → seguimiento
```

## Negociar sin ocultar el desacuerdo

Una posible propuesta es limitar la primera fase a una prueba local con datos sintéticos: mostrar los estados a producto, inyectar fallos con operaciones y revisar el contenido de la cola con seguridad. Antes de prometer un despliegue, habría que acordar carga, objetivos de recuperación, tratamiento de duplicados y presupuesto.

Esta propuesta intenta reducir incertidumbre con una inversión acotada, pero también tiene costes: retrasa una decisión definitiva y ocupa tiempo de varias personas. Si producto necesita una fecha, la conversación debe mostrar qué puede entregarse con seguridad en ese plazo y qué riesgos no se pueden eliminar todavía.

El [ejercicio de decisión](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/staff-review/DECISION-EXERCISE.md) hace explícita esa separación. Propone enseñar a producto una demostración con datos ficticios mientras ingeniería ensaya caídas, operaciones revisa la recuperación y seguridad examina qué datos entrarían en la cola. Eso permitiría **investigar**, si se acordaran tiempo y responsables; no autorizaría todavía tráfico real.

También propone preparar respuestas para evidencias diferentes:

| Observación hipotética | Respuesta que se llevaría a revisión |
| --- | --- |
| Un reintento causa dos efectos en el proveedor simulado. | Detener la promoción, registrar la secuencia y revisar el diseño. |
| No aparecen duplicados en 100 repeticiones, pero faltan objetivos de recuperación y política de datos. | Mantener la prueba acotada; cero fallos observados no demuestra riesgo cero ni cubre las condiciones reales. |
| Los criterios acordados se cumplen y las personas responsables revisan la evidencia. | La autoridad designada podría decidir si avanzar, dejando constancia de las condiciones. |

No se han realizado estas pruebas ni celebrado esa revisión. La matriz sirve para practicar cómo ligar una recomendación a observaciones que podrían cambiarla; los criterios, responsables, autoridad y fecha siguen pendientes. Evita presentar como acuerdo una propuesta que otras personas aún no han podido examinar.

Si persiste el desacuerdo, registra las alternativas, sus consecuencias, la información disponible y quién tiene autoridad para decidir. No conviertas el silencio de una persona en aprobación. Un ADR puede conservar el resultado y las condiciones para revisarlo, como vimos en la [entrega sobre RFC y design reviews](/posts/rfc-adr-design-review-decisiones-arquitectura).

## Una decisión documentada necesita seguimiento

En el ejercicio dejamos la decisión en estado **propuesto**: hacer una prueba acotada de BullMQ y mantener abierta la comparación con Temporal. No se han asignado responsables reales ni fechas. El documento sugiere qué perfiles deberían participar y qué evidencia necesitan:

- Producto y soporte: escenarios de usuario y definición del resultado visible.
- Ingeniería y operaciones: pruebas de recuperación, capacidad y coste.
- Seguridad y responsables de datos: acceso, retención y manejo de información.
- Integración: límites de idempotencia y conciliación con el proveedor concreto.

La propuesta debe revisarse si falla un criterio acordado o si cambian los requisitos. Después de una decisión real, el seguimiento podría medir tiempo de recuperación, trabajos pendientes, fallos de conciliación y esfuerzo operativo. Esas métricas necesitan una línea base y una ventana; no se pueden inventar para completar el relato.

## Mentoría: ampliar la capacidad del equipo

Mentorizar no significa reservar las decisiones difíciles para una persona. Puede consistir en ayudar a alguien a formular el experimento, revisar sus supuestos y darle espacio para presentar los resultados. Una revisión conjunta con alguien de operaciones también puede enseñar al equipo qué ocurre después del despliegue.

El objetivo es que más personas puedan tomar buenas decisiones con el contexto adecuado. A veces eso requiere escribir una guía o simplificar una interfaz; otras, acompañar una conversación o conectar a quienes poseen información complementaria. El formato depende del problema, no de un ritual obligatorio.

## Cómo evaluar la calidad de la decisión

Un buen resultado no demuestra por sí solo que el proceso fuera bueno: una decisión arriesgada puede salir bien por suerte. Tampoco un resultado negativo significa automáticamente que se ignorara la evidencia disponible. Para aprender, conviene revisar qué se sabía entonces, qué alternativas se consideraron, cómo se trató la incertidumbre y si el equipo reaccionó cuando aparecieron datos nuevos.

La calidad también se refleja en si las personas afectadas pudieron participar, si los riesgos tienen responsables y si existe una forma viable de corregir el rumbo. El [estudio de caso anterior](/posts/como-escribir-estudio-caso-ingenieria) muestra cómo comunicar esos límites sin exagerar resultados.

## Qué demuestra un portfolio individual

Un proyecto personal puede mostrar diseño, pruebas, claridad de escritura y capacidad de explicar trade-offs. Una revisión simulada puede mostrar cómo prepararías preguntas y organizarías una decisión. No prueba por sí sola que hayas influido en equipos reales, negociado prioridades o mentorizado a otras personas.

Cuando exista experiencia real que puedas compartir, describe tu contribución, la participación de otras personas, el resultado observado y sus límites. Si no puedes divulgar datos, explícalo y usa ejemplos autorizados o sintéticos sin atribuirles impacto real.

El [ejercicio completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/staff-review/REVIEW.md) está preparado para practicar esta conversación. Su valor está en hacer visibles las preguntas pendientes; una decisión organizativa real necesita a las personas afectadas y evidencia de su contexto.
