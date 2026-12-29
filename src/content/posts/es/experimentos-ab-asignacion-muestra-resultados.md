---
id: "P170-AB"
title: "Experimentos A/B: cómo comparar variantes sin sacar conclusiones antes de tiempo"
published: "2026-12-08T13:00:00Z"
locale: "es"
translationKey: "ab-experiments-assignment-sample-results"
slug: "experimentos-ab-asignacion-muestra-resultados"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P082", "P083", "P169-PRODUCT-METRICS"]
description: "Diseña un experimento A/B con asignación estable, control de SRM y análisis de incertidumbre."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["experimentos", "producto", "estadistica", "ab-testing"]
---

Una nueva pantalla de onboarding consigue más activaciones que la anterior durante el primer día. ¿La publicamos para todo el mundo? Quizá la diferencia se deba al cambio, pero también puede deberse a variación aleatoria, a una mezcla distinta de usuarios o a eventos que no se registraron igual en ambos grupos.

Un experimento A/B bien diseñado ayuda a separar esas explicaciones. Vamos a partir de la métrica de activación del [artículo anterior](/posts/metricas-producto-eventos-funnels-cohortes), definir una comparación y analizar datos sintéticos sin declarar un ganador.

## Qué queremos comparar

Supongamos que queremos saber si una nueva presentación del onboarding cambia la proporción de personas que crean su primer proyecto dentro de las 24 horas posteriores al inicio. La variante **A** es la experiencia actual y **B** la nueva.

Antes de empezar conviene escribir la población elegible, la unidad de asignación, el periodo, la métrica principal y los guardrails. También hay que acordar qué diferencia sería suficientemente relevante para justificar el cambio. Una mejora estadísticamente detectable puede ser demasiado pequeña para compensar sus costes; una diferencia observada grande con poca evidencia tampoco garantiza que sea real.

```text
personas elegibles → asignación previa al tratamiento
                         ├── A: experiencia actual ──→ resultado
                         └── B: experiencia nueva ──→ resultado
                                                ↓
                                  comparar con incertidumbre
```

La asignación aleatoria, aplicada correctamente antes de que la variante influya en la inclusión, hace que los grupos sean comparables en promedio. No garantiza que queden idénticos en una ejecución concreta. Tampoco elimina problemas como pérdida diferencial de datos, interferencia entre usuarios o cambios concurrentes.

## Asignación estable y exposición

Si la unidad es una cuenta, la misma cuenta debe mantener su variante durante el experimento. Un mecanismo habitual calcula un bucket a partir de una identidad estable y un identificador del experimento. Conviene fijar la versión de ese mecanismo y no cambiar sus reglas a mitad de la prueba. Si una persona usa varias cuentas o comparte dispositivo con otras, la unidad elegida puede no coincidir con la persona real.

**Asignación** significa que una unidad se ha distribuido a un grupo. **Exposición** significa que realmente ha llegado a encontrarse con la experiencia, según una definición acordada. Registrar ambas cosas permite diagnosticar problemas. Si analizamos solo a quienes se expusieron y la propia variante afecta a esa exposición, podemos seleccionar grupos distintos y perder las ventajas de la asignación inicial.

Una estrategia frecuente es analizar a todas las unidades asignadas elegibles, según la variante asignada: **intention to treat**. Hay que especificar cómo se definen las personas elegibles, si todas tienen oportunidad de completar la ventana y cómo tratar resultados que no se pueden observar. No se deben convertir automáticamente los datos ausentes en fracasos sin justificarlo.

## Tamaño de muestra y duración

El tamaño necesario depende, entre otras cosas, de la tasa de referencia, la diferencia mínima que queremos detectar, la variabilidad, el nivel de significación, la potencia deseada y la unidad de análisis. Si el efecto relevante es pequeño, normalmente hacen falta más observaciones. La duración también debe cubrir ciclos de comportamiento importantes y el tiempo necesario para observar los resultados.

No basta con elegir un número de usuarios porque sea redondo. Antes del experimento, calcula el tamaño con un método adecuado a la métrica y al diseño; documenta sus hipótesis y revisa si el tráfico disponible permite alcanzarlo. El [trabajo de Microsoft Research sobre planificación de experimentos](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/06/ftir-online-evaluation-final-journal.pdf) desarrolla la relación entre efecto, variabilidad y tamaño.

## Comprueba el reparto antes de interpretar

Si se ha planificado una asignación 50/50, una diferencia pequeña en los recuentos puede aparecer por azar. Una discrepancia demasiado grande para el mecanismo supuesto se conoce como **sample ratio mismatch** (**SRM**). Puede señalar problemas de asignación, registro, filtrado o procesamiento; hay que investigar en qué etapa aparece antes de confiar en el análisis.

El contraste debe aplicarse a las unidades y proporciones que realmente corresponden al diseño. Comprobar asignaciones y exposiciones por separado puede ayudar a localizar dónde surge una diferencia. La ausencia de una alerta no demuestra que no haya sesgos: un control de SRM solo examina una parte de la calidad del experimento. Microsoft Research describe sus causas y diagnóstico en [esta guía](https://www.microsoft.com/en-us/research/publication/diagnosing-sample-ratio-mismatch-in-online-controlled-experiments-a-taxonomy-and-rules-of-thumb-for-practitioners/).

## Laboratorio con 2.000 usuarios sintéticos

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ab-experiment) genera identidades ficticias, las distribuye mediante un hash estable y simula un resultado binario para cada una. La regla de generación usa probabilidades de activación de `0,40` para A y `0,42` para B; son parámetros de la simulación, no datos observados de una aplicación.

La asignación simplificada usa un namespace propio del experimento:

```python
def variant(user_id):
    value = uniform("onboarding-v1-assignment", user_id)
    return "A" if value < 0.5 else "B"
```

`uniform` convierte parte de un SHA-256 en un número entre cero y uno. Esta construcción hace reproducible el ejemplo, pero un hash estable por sí solo no demuestra que un sistema real tenga una aleatorización válida. Para producción hay que diseñar el mecanismo, la identidad, la persistencia, la privacidad y el registro de asignaciones antes de aplicarlo.

| Medida | A | B |
| --- | ---: | ---: |
| Personas asignadas | 1.027 | 973 |
| Activadas | 406 | 406 |
| Tasa observada | 39,53 % | 41,73 % |

El contraste binomial bilateral del reparto 50/50 da `p ≈ 0,236`. Con un umbral ilustrativo de `0,01`, no detectamos SRM en estas asignaciones. Esto no prueba que los datos estén completos; en la simulación hemos supuesto que observamos a todas las personas asignadas.

La diferencia observada **B − A** es de **2,19 puntos porcentuales**. Un intervalo aproximado de confianza del 95 % para esa diferencia va de **−2,11 a 6,50 puntos porcentuales**. Incluye tanto una posible caída como una mejora. No hay base suficiente en este ejemplo para proclamar una variante ganadora ni para afirmar que no exista ningún efecto.

El intervalo usa una aproximación normal no agrupada, un horizonte fijo y la hipótesis de unidades independientes. Otros diseños, muestras pequeñas, métricas no binarias o usuarios relacionados requieren métodos adecuados a esas condiciones. Los números son sintéticos y no se ha calculado potencia para ellos.

### Qué pasa si faltan resultados, aunque conozcamos la asignación

El informe anterior supone observación completa. Para explorar otro caso, ocultemos **hipotéticamente** los resultados de 200 personas de B: 100 que en la simulación original se activaron y 100 que no. Conservamos todas las asignaciones y todos los resultados de A. La prueba de SRM sobre asignaciones sigue utilizando `1.027` y `973`, así que su resultado no cambia; no hemos comprobado con ella la completitud de los resultados.

| Grupo | Asignadas | Resultado observado | Activadas observadas | Tasa entre observadas |
| --- | ---: | ---: | ---: | ---: |
| A | 1.027 | 1.027 | 406 | 39,53 % |
| B | 973 | 773 | 306 | 39,59 % |

La diferencia entre las tasas observadas es de unos **0,05 puntos porcentuales**, pero no responde sin más a la comparación de todas las personas asignadas. En B falta el resultado de `200/973`, aproximadamente el `20,6 %`. Si no supiéramos nada de esos resultados salvo que son binarios, los extremos posibles para la tasa completa de B serían `306/973 = 31,45 %` y `506/973 = 52,00 %`. Frente a la tasa completa de A, la diferencia B − A quedaría entre aproximadamente **−8,08 y +12,47 puntos**.

Estos son **límites aritméticos para esta cohorte fija**, no un intervalo de confianza ni una estimación causal. En nuestro ejemplo artificial sí conocemos que ocultamos 100 activaciones y 100 no activaciones; en una aplicación real esos resultados podrían no ser recuperables y su ausencia podría depender del comportamiento o de la variante. Tratar los 200 como no activados o ignorarlos sin justificarlo introduce supuestos adicionales.

```bash
python3 packages/ab-experiment/partial_outcomes.py
python3 -m unittest discover -s packages/ab-experiment -p test_partial_outcomes.py -v
```

El ejemplo original no tiene pérdidas; esta modificación es una prueba de sensibilidad construida a partir de sus recuentos. En un experimento real conviene informar de la cobertura por grupo y revisar las etapas de asignación, exposición y recogida del resultado. Un contraste sobre las unidades con resultado observado puede mostrar un desequilibrio distinto del de asignación, pero no identifica por sí solo la causa de los datos ausentes. [Microsoft Research](https://www.microsoft.com/en-us/research/articles/data-quality-fundamental-building-blocks-for-trustworthy-a-b-testing-analysis/) describe cómo las pérdidas de telemetría pueden afectar a la interpretación de un experimento.

## Qué significa confianza y qué no significa

Un intervalo de confianza del 95 % procede de un método que, bajo sus supuestos y en repeticiones del procedimiento, cubriría el valor verdadero en torno al 95 % de los casos. No es una probabilidad del 95 % de que este intervalo concreto contenga el valor, ni una garantía de que los datos estén libres de sesgos.

El valor `p` de SRM tampoco mide la probabilidad de que la asignación sea correcta. Describe cuán compatibles son los recuentos observados, o más extremos según la prueba, con el modelo de reparto supuesto. Si detectamos un problema de calidad, lo apropiado es investigarlo antes de interpretar el efecto.

## Evita cambiar la pregunta hasta encontrar una señal

Mirar repetidamente una prueba convencional y detenerla justo cuando el resultado parece favorable puede aumentar las falsas alarmas. Cambiar la métrica principal, probar muchos segmentos y comunicar solo el que sale bien es otra forma de **p-hacking**.

Define por adelantado el horizonte o emplea un método secuencial diseñado para las revisiones previstas. Registra cambios de plan, distingue análisis exploratorios de confirmatorios y considera la multiplicidad de métricas o segmentos. Los guardrails de errores y latencia pueden justificar detener una prueba por seguridad incluso si la métrica principal aún no permite decidir; esa regla también debe estar acordada de antemano.

## Antes de tomar una decisión

Revisa que la asignación y la exposición se registraron como se esperaba, que las cohortes han madurado y que la calidad de eventos es comparable. Interpreta el tamaño del efecto y su incertidumbre junto con los guardrails, los costes y el contexto de producto.

El [código y las pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ab-experiment) permiten reproducir el reparto y el análisis. Un experimento aporta evidencia para una decisión; no sustituye la definición previa de qué cambio merece la pena ni la investigación de los problemas que encuentren las personas usuarias. La siguiente entrega desarrolla [la diferencia entre analizar por asignación y por exposición](/posts/experimentos-ab-asignacion-exposicion-sesgo) con un ejemplo numérico.
