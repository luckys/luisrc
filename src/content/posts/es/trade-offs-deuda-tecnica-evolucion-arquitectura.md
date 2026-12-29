---
id: "P172-TRADEOFFS"
title: "Trade-offs y deuda técnica: decidir cómo evolucionar una arquitectura"
published: "2026-12-10T13:00:00Z"
locale: "es"
translationKey: "tradeoffs-technical-debt-architecture-evolution"
slug: "trade-offs-deuda-tecnica-evolucion-arquitectura"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P046", "P171-ARCH-REVIEW"]
description: "Compara alternativas con costes explícitos y prepara una evolución incremental con criterios de revisión."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["arquitectura", "deuda-tecnica", "trade-offs", "modernizacion"]
---

El despliegue de una aplicación tarda demasiado y alguien propone dividirla en microservicios. La idea podría resolver un problema de autonomía, pero también podría añadir llamadas de red, despliegues y datos que mantener coordinados.

Antes de elegir una arquitectura conviene identificar el obstáculo concreto y comparar el coste de las alternativas durante un periodo relevante. En esta entrega utilizaremos un caso ficticio para decidir si mantener un módulo dentro de un monolito o extraerlo a un servicio independiente.

## Cada alternativa cambia los costes y los riesgos

Un **trade-off** aparece cuando una decisión mejora algo a cambio de otro coste o limitación. Un servicio independiente puede permitir desplegar o escalar una parte por separado. A cambio, el equipo debe operar otra unidad, definir contratos y manejar fallos de comunicación y consistencia entre procesos.

Un **monolito modular** mantiene una aplicación desplegable con límites internos definidos. Puede facilitar cambios y transacciones locales, pero un despliegue sigue afectando a toda la unidad y es posible que partes distintas compitan por los mismos recursos. La modularidad no aparece automáticamente por tener carpetas separadas: necesita responsabilidades, contratos y reglas de dependencia. La [entrega sobre ownership en un monolito modular](/posts/monolito-modular-ownership-datos-api-publica) desarrolla esos límites.

Tampoco debemos concluir que una distribución en servicios es incorrecta. Si existe una necesidad real de desplegar de forma independiente, aislar un fallo o escalar una función con un perfil distinto, puede merecer su coste. La [guía de arquitectura de Microsoft](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices) describe beneficios y dificultades de esta opción.

## Qué llamamos deuda técnica

La **deuda técnica** es una metáfora para describir el coste futuro asociado a una solución que facilita algo ahora y hará más caro cambiar o mantener el sistema después. Puede surgir de una decisión consciente bajo presión o de conocimiento que aparece más tarde.

No todo código que no nos gusta es deuda. Para priorizarla ayuda formular un problema observable: «cada cambio en facturación requiere modificar cinco módulos y coordinar dos equipos» es más útil que «la arquitectura está mal». Después podemos estimar la frecuencia de ese trabajo adicional, el riesgo que introduce y cuánto costaría reducirlo.

Pagar deuda también consume capacidad que podría destinarse a otras necesidades. La pregunta es cuándo el beneficio esperado de reducirla compensa el esfuerzo y el riesgo del cambio. Si no sabemos la respuesta, podemos empezar por medir o acotar una intervención pequeña.

## Laboratorio: mantener el módulo o extraerlo

Imaginemos una aplicación de gestión documental que genera informes. El equipo conoce bien el proceso, pero sospecha que algunas dependencias internas dificultan sus cambios. No hay evidencia de que necesite despliegue independiente ni una capacidad distinta del resto. Estas condiciones son **hipótesis del caso**, no datos de una empresa real.

Comparamos dos opciones durante seis meses:

- **A. Mantener y modularizar:** clarificar contratos internos, responsables de datos y pruebas, conservando un despliegue común.
- **B. Extraer un servicio:** trasladar la generación de informes a una unidad desplegable independiente y operar sus comunicaciones y datos.

```text
A: aplicación ── módulo de informes ── datos del módulo
B: aplicación ── contrato de red ── servicio de informes ── datos propios
```

El segundo dibujo no implica que mover datos sea automático ni que todas las operaciones deban ser asíncronas. La propiedad de las escrituras y la compatibilidad con consumidores deben diseñarse para cada migración.

## Una estimación de costes, con sus límites

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/architecture-tradeoffs) utiliza un coste hipotético de **80 €/hora** y estos valores inventados:

| Concepto | A: modularizar | B: extraer |
| --- | ---: | ---: |
| Trabajo inicial | 90 horas | 260 horas |
| Trabajo recurrente | 12 horas/mes | 24 horas/mes |
| Infraestructura adicional | 500 €/mes | 900 €/mes |
| Total estimado a seis meses | 15.960 € | 37.720 € |

La operación es la misma para ambas opciones:

```python
engineering = (initial_hours + months * monthly_hours) * hourly_cost
infrastructure = months * monthly_infrastructure
total = engineering + infrastructure
```

Con estas hipótesis, B cuesta **21.760 €** más en el periodo. La calculadora y sus pruebas permiten cambiar los valores. El resultado solo prueba la aritmética de estos supuestos: no demuestra que una arquitectura sea más barata en otra organización.

Puedes variar el horizonte y el trabajo mensual supuesto para el servicio extraído. Las barras representan únicamente los costes calculados con las demás cifras de la tabla; no incluyen beneficios ni riesgos, y los importes no se ajustan por inflación o descuento.

<iframe src="/assets/interactive/architecture-costs/explorer.html" title="Comparación interactiva de costes arquitectónicos" loading="lazy" style="width:100%;height:1000px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir la comparación en una pestaña](/assets/interactive/architecture-costs/explorer.html).

Una evaluación de **total cost of ownership** (**TCO**) debería incluir también formación, licencias, soporte, observabilidad, operación, transición en paralelo, incidentes y retirada del sistema antiguo, además de los beneficios esperados. Aquí no hemos cuantificado esos conceptos ni ingresos, impacto de caídas o autonomía de despliegue; por tanto, la tabla no es un TCO completo.

El **coste de oportunidad** pregunta qué dejamos de hacer al dedicar el equipo a esta iniciativa. Si las horas de ingeniería ya se han convertido en euros en la tabla, no debemos sumarlas de nuevo como otro gasto monetario sin explicar qué concepto adicional estamos valorando.

### ¿Qué tendría que cambiar para compensar la extracción?

En lugar de tratar las cifras de la tabla como predicciones, podemos calcular un **umbral de sensibilidad**. La extracción cuesta `13.600 €` más al principio: `(260 − 90) × 80`. Además, con las hipótesis actuales cuesta `1.360 €` más al mes: `(24 − 12) × 80 + (900 − 500)`.

Para igualar el coste de modularizar al finalizar seis meses, tendría que aportar un ahorro adicional constante de al menos:

```text
ahorro mensual necesario = sobrecoste inicial / meses + sobrecoste mensual
                         = 13.600 / 6 + 1.360 ≈ 3.626,67 € al mes
```

Ese ahorro debe ser **adicional a lo que ya está contado**. Por ejemplo, si parte de las 24 horas mensuales del servicio ya incluye atender incidencias, no podemos volver a contar como beneficio el mismo tiempo evitado. Tampoco sabemos aún si la extracción reduciría incidentes, permitiría más despliegues o generaría ese ahorro.

Como escenario puramente hipotético, si existiera un ahorro verificable de `4.000 €/mes` desde el primer mes y se mantuvieran las demás cifras, la diferencia acumulada a seis meses sería `21.760 − 6 × 4.000 = −2.240 €`: la extracción resultaría más barata en este modelo. Compensaría el sobrecoste inicial después de aproximadamente `13.600 / (4.000 − 1.360) = 5,15 meses`. Si el ahorro no supera `1.360 €/mes`, no compensa el sobrecoste inicial bajo estas hipótesis constantes.

```bash
python3 packages/architecture-tradeoffs/sensitivity.py
python3 -m unittest discover -s packages/architecture-tradeoffs -p test_sensitivity.py -v
```

Este cálculo no incorpora inflación, descuento financiero, cambios de carga, costes de transición omitidos ni incertidumbre sobre el ahorro. Además, supone que el beneficio empieza inmediatamente y se mantiene cada mes. Si aparece más tarde o tiene costes propios, hay que modificar el modelo. El análisis de sensibilidad señala **qué dato convendría investigar**; no demuestra que dicho ahorro exista. Una [guía de análisis de alternativas](https://www.dau.edu/sites/default/files/2024-06/PS%20BCA%20Guidebook%20Final%20Version%2027%20June%202024.pdf) recomienda explicitar las variables modificadas y cómo afectan a la decisión.

## Una decisión condicionada, no una regla universal

Para este escenario preferimos **reforzar primero los límites del módulo dentro del monolito**. La razón es que, con los datos propuestos, la extracción añade trabajo y operación sin un beneficio independiente demostrado. No tenemos una medición que permita afirmar que el monolito cumplirá cualquier carga futura.

Revisaríamos la decisión si, por ejemplo, una necesidad medible de escalado independiente no pudiera atenderse razonablemente dentro de la aplicación, si los despliegues compartidos incumplieran objetivos de forma sostenida o si el coste real de mantener los límites superara el previsto. Antes de extraer, convendría comprobar que esos problemas se deben a la arquitectura y no a una prueba lenta, una consulta ineficiente o falta de automatización.

El [caso completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/architecture-tradeoffs) incluye preguntas y pasos para esa revisión. Como en el [artículo sobre RFC y ADR](/posts/rfc-adr-design-review-decisiones-arquitectura), la decisión debe registrar contexto, alternativas, incertidumbre y quién la revisará.

## Build vs buy: compara responsabilidades, no solo licencias

Otra decisión frecuente es construir una capacidad o contratarla. Una solución propia da control sobre comportamiento y evolución, pero exige desarrollo, soporte y seguridad continuos. Una solución externa puede reducir parte de ese trabajo, aunque añade dependencia contractual, integración, posibles límites de datos y un camino de salida que hay que entender.

Para comparar, usa el mismo horizonte y carga esperada. Incluye costes de integración, migración, operación y salida; revisa si el producto cubre los requisitos imprescindibles y cómo se gestionan sus fallos. El precio de una licencia es solo una parte del coste, igual que el esfuerzo inicial es solo una parte de construir.

## Modernizar sin perder compatibilidad

Si más adelante se decide extraer el módulo, una migración gradual permite aprender antes de mover todo el tráfico:

1. Medir el comportamiento actual e identificar consumidores, contratos y propietario de cada dato.
2. Introducir una interfaz estable y pruebas de contrato; definir quién puede escribir durante cada fase.
3. Probar con datos sintéticos y mover un subconjunto de solicitudes nuevas, con observabilidad y límites acordados.
4. Vigilar errores, latencia, reconciliación y costes; detener la entrada de trabajo nuevo si se incumplen los criterios.
5. Drenar o conciliar trabajos en curso y retirar el camino antiguo solo después de verificar el resultado.

Escribir simultáneamente en dos sistemas no hace que ambas escrituras sean atómicas. Hay que diseñar recuperación, idempotencia y reconciliación. Si se revierte el tráfico, las operaciones ya realizadas en el servicio nuevo siguen existiendo y necesitan tratamiento explícito. La [guía de evaluación de microservicios de Microsoft](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/microservices-assessment) señala los retos de propiedad y sincronización de datos.

## Qué evidencia revisaría el equipo

Antes de comprometer una migración, reuniría tiempos reales de despliegue, frecuencia y causa de incidentes, carga por función, dependencias entre módulos y estimaciones revisadas por quienes operarían ambas opciones. Después acordaría un responsable, un presupuesto y una fecha o condición para reconsiderar la decisión.

La arquitectura evoluciona mejor cuando la decisión puede revisarse con nueva información. Elegir hoy el monolito modular no impide extraer mañana una capacidad que tenga un beneficio demostrado; también evita pagar una complejidad cuyo valor todavía no conocemos.
