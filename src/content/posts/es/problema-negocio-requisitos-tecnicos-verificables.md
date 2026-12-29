---
id: "P168-PRODUCT-PROBLEM"
title: "Del problema de negocio al requisito técnico verificable"
published: "2026-12-06T13:00:00Z"
locale: "es"
translationKey: "business-problem-verifiable-requirements"
slug: "problema-negocio-requisitos-tecnicos-verificables"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P042"]
description: "Convierte una petición ambigua en hipótesis, métricas, restricciones y escenarios comprobables."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["producto", "requisitos", "ingenieria-de-software", "decisiones"]
---

«Están fallando los pagos. Añadid reintentos». La petición parece concreta, pero mezcla un síntoma con una solución. Si el proveedor ha cobrado y se ha perdido la respuesta, repetir la operación sin comprobar su estado podría empeorar el problema.

Antes de diseñar una solución necesitamos saber qué significa «fallar», a quién afecta y qué condiciones no podemos romper. Vamos a convertir esa frase en hipótesis y escenarios verificables mediante un caso ficticio, independiente de cualquier producto real.

## Empieza por las personas y el resultado que necesitan

Un **stakeholder** es una persona o grupo afectado por el problema o por la solución. En este caso, la persona que compra necesita completar su pedido sin incertidumbre sobre el cobro; el comercio necesita saber si puede prepararlo; soporte necesita investigar incidencias; y el equipo de operaciones necesita conciliar lo ocurrido con el proveedor.

No todas estas personas ven el mismo problema. Una compra aparentemente fallida puede ser un rechazo legítimo, una caída de la página o un cobro confirmado cuya respuesta no llegó. Hablar con quienes reciben las incidencias y revisar evidencia ayuda a separar esas posibilidades. Una sugerencia de una parte interesada es una hipótesis hasta que se contrasta.

La idea de **Jobs to Be Done** (**JTBD**) ayuda a describir el progreso que alguien intenta conseguir en una situación. Una formulación inicial podría ser: «Cuando confirmo un pedido, quiero conocer el resultado del pago para saber si debo esperar o actuar». Es una hipótesis de necesidad, no una cita de una entrevista que no hemos hecho.

La [guía de investigación de GOV.UK](https://www.gov.uk/service-manual/user-research/start-by-learning-user-needs) recomienda expresar las necesidades en términos del problema de la persona y validarlas con investigación, sin incrustar una solución en la frase.

## De un síntoma a hipótesis contrastables

Imaginemos que soporte observa más consultas de clientes que desconocen el estado de su pedido. Antes de proponer cambios, planteamos explicaciones alternativas:

| Hipótesis | Evidencia que buscaríamos | Qué podría refutarla |
| --- | --- | --- |
| La respuesta del proveedor tarda más que el timeout del servicio. | Duración por etapa, identificadores correlacionados y resultados posteriores. | El aumento no coincide con timeouts o la mayoría termina en rechazo definitivo. |
| El proveedor rechaza más operaciones por un cambio en reglas o datos. | Códigos de rechazo agregados por periodo y proveedor. | Los rechazos permanecen estables y aumenta otro tipo de fallo. |
| La interfaz no refleja confirmaciones recibidas. | Comparación entre estado del proveedor, eventos internos y vista mostrada. | La vista coincide con el estado disponible en los casos revisados. |

Estas causas son posibilidades, no hallazgos del laboratorio. También revisaríamos si cambiaron la mezcla de usuarios, los proveedores o la instrumentación. No necesitamos escoger una arquitectura para comenzar a medir.

```text
síntoma → personas afectadas → hipótesis → evidencia → objetivo → escenarios → solución
                                                ↑                         │
                                                └──── revisar supuestos ──┘
```

## Define una métrica sin esconder los casos desconocidos

Una métrica útil necesita población, ventana y denominador. Para el ejemplo proponemos:

```text
tasa de confirmación a 30 minutos =
  pedidos elegibles con confirmación disponible dentro de 30 minutos
  ─────────────────────────────────────────────────────────
  pedidos elegibles que iniciaron el pago hace al menos 30 minutos
```

Los rechazos y los resultados desconocidos siguen en el denominador. La cohorte debe haber alcanzado los 30 minutos antes de calcularse; de lo contrario estaríamos comparando pedidos que aún no han tenido el mismo tiempo para resolverse. También hay que acordar qué pedidos son elegibles, cómo se identifican y cómo se manejan correcciones o confirmaciones tardías.

Este indicador no es una tasa pura de fallos técnicos: incluye rechazos legítimos y puede variar por factores ajenos al servicio. Por eso lo acompañaríamos de resultados desconocidos, rechazos por categoría, tiempo hasta conocer el estado y posibles cobros duplicados, con sus propias definiciones. La métrica de producto no sustituye los controles de seguridad ni las métricas operativas.

## Un pequeño laboratorio con datos ficticios

El [ejemplo reproducible](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/problem-framing) parte de 100 pedidos ya maduros: 85 confirmados, 5 rechazados y 10 con resultado desconocido. La tasa propuesta es **85/100 = 85 %**. Si elimináramos los 10 desconocidos, obtendríamos 85/90 ≈ 94,4 % y ocultaríamos precisamente los casos que necesitan investigación.

```python
confirmed = sum(order["status_at_30m"] == "confirmed" for order in orders)
rate = confirmed / len(orders)
```

El código completo comprueba que la cohorte no esté vacía, que los identificadores sean únicos y que los estados sean conocidos. Sus pruebas verifican que los desconocidos permanezcan en el denominador. No procesa pagos, no consulta un proveedor y presupone que cada fila ya contiene el estado correcto a los 30 minutos.

Estos números son inventados para explicar la definición. No representan una línea base real ni prueban que un cambio haya mejorado nada. Antes de fijar un objetivo habría que medir una línea base fiable, elegir una ventana y acordar el nivel de mejora con quienes responden por el resultado.

### ¿Ocurrió a tiempo o lo supimos a tiempo?

La palabra «confirmado» necesita una precisión adicional. En esta versión del indicador contamos la confirmación si **estaba disponible para el sistema antes o exactamente al cumplirse el minuto 30**. Esa no es necesariamente la misma pregunta que «el proveedor confirmó el pago antes del minuto 30», porque la información puede llegar después.

Un segundo ejemplo, independiente de los 100 pedidos anteriores, usa cuatro pedidos iniciados a las `10:00 UTC`:

| Pedido | Resultado | Ocurre | Disponible en el sistema | Estado conocido a las 10:30 |
| --- | --- | --- | --- | --- |
| A | Confirmado | 10:05 | 10:06 | Confirmado |
| B | Rechazado | 10:12 | 10:13 | Rechazado |
| C | Confirmado | 10:10 | 10:45 | Desconocido |
| D | Confirmado | 10:45 | 10:50 | Desconocido |

A las 12:00 ya conocemos todos los resultados, pero al reconstruir **qué se sabía a los 30 minutos**, C y D siguen siendo desconocidos en esa instantánea. La tasa es `1/4 = 25 %`. Si después quisiéramos medir cuántos pagos *ocurrieron* dentro de la ventana, obtendríamos otra métrica: C contaría aunque se conociera más tarde. Las dos preguntas pueden ser útiles; mezclarlas cambia el significado del indicador.

```bash
python3 packages/problem-framing/cohort_timeline.py
python3 -m unittest discover -s packages/problem-framing -p test_cohort_timeline.py -v
```

El ejercicio excluye pedidos que aún no han cumplido los 30 minutos, incluye el límite exacto y exige fechas con zona horaria. Por simplicidad acepta como máximo un resultado terminal por pedido y rechaza duplicados o cronologías inválidas. No implementa un proveedor de pagos, correcciones ni conciliación. En una integración real habrá que acordar qué instante y qué fuentes gobiernan la métrica; por ejemplo, [Stripe documenta](https://docs.stripe.com/webhooks) que algunos resultados llegan mediante eventos asíncronos.

## Restricciones e invariantes antes de la solución

En la entrega sobre [requisitos, capacidad e invariantes](/posts/requisitos-capacidad-invariantes-servicio) vimos cómo convertir estos conceptos en límites de diseño. Aquí partimos de la conversación que permite descubrirlos.

Una **restricción** limita las alternativas: por ejemplo, un presupuesto, un plazo, la compatibilidad con el proveedor o una obligación aplicable que el equipo debe verificar. Un **invariante** describe una condición que el sistema debe conservar en los casos definidos.

Para este caso podríamos proponer: «La pérdida de una respuesta no debe llevar al sistema a afirmar que el cobro falló sin comprobar su estado». Otra condición sería que una misma operación lógica use una clave de idempotencia estable cuando el proveedor lo admita. Esto reduce riesgos, pero no garantiza por sí solo que nunca exista un cobro duplicado: hay que conocer el alcance y la caducidad de esa clave y conciliar con el proveedor.

Estas reglas deben acordarse con producto, operaciones y las personas responsables de los riesgos. No conviene prometer un comportamiento absoluto que dependa de sistemas externos sin conocer sus contratos y límites.

## Convierte las reglas en escenarios comprobables

Los criterios de aceptación describen qué debe observarse en una situación concreta. Para el caso ficticio proponemos:

1. **Confirmación recibida:** dado un pedido pendiente, cuando se registra una confirmación válida del proveedor, el estado mostrado pasa a confirmado y el pedido se cuenta según la ventana acordada.
2. **Rechazo definitivo:** cuando el proveedor comunica un rechazo, el estado lo refleja y la persona recibe una indicación para actuar. El pedido permanece en el denominador de la métrica.
3. **Timeout:** si no se conoce el resultado, el estado permanece pendiente; el sistema consulta o concilia antes de decidir qué hacer con otro intento.
4. **Notificación duplicada o tardía:** una repetición no aplica dos veces la misma transición; una confirmación tardía se registra y sigue una política explícita para corregir el estado y los informes.

Son escenarios propuestos, no pruebas de integración que ya hayan pasado. Para convertirlos en pruebas ejecutables faltaría concretar contratos, plazos, errores, acceso a un entorno del proveedor y resultados esperados con las partes implicadas. El [README del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/problem-framing) amplía los casos y sus límites.

## Prioriza por riesgo y coste de oportunidad

No todas las hipótesis merecen la misma inversión. Una primera revisión de casos y trazas puede ser barata y descartar una explicación; un rediseño de pagos requiere más tiempo y puede retrasar otras mejoras. Ese trabajo que dejamos de hacer también tiene un coste: es el **coste de oportunidad**.

Una priorización razonable explicita impacto posible, alcance, incertidumbre, esfuerzo y riesgo de esperar. Por ejemplo, si existe evidencia de posibles cobros duplicados, contener e investigar ese riesgo puede preceder a optimizar una pantalla. Si el problema principal resulta ser información poco clara pese a pagos correctamente resueltos, quizá convenga mejorar el estado mostrado y las herramientas de soporte. La elección depende de evidencia que el ejemplo aún no tiene.

## La decisión que debe salir de la conversación

Al terminar, el equipo debería poder explicar qué resultado quiere mejorar, cómo lo medirá, qué restricciones respetará y qué escenarios demostrará. También debe dejar anotadas las incógnitas, quién las resolverá y cuándo se revisará la decisión.

No hace falta resolver toda la arquitectura antes de escribir una primera versión del requisito. Sí hace falta poder cambiarlo cuando la evidencia contradiga nuestras hipótesis. En la siguiente entrega veremos cómo instrumentar métricas de producto y comprobar que los datos que llegan permiten responder a las preguntas que hemos planteado.
