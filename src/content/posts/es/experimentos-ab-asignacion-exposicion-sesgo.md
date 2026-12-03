---
id: "P170-EXPOSURE"
title: "A/B testing: por qué filtrar por exposición puede cambiar la comparación"
published: "2026-12-08T13:30:00Z"
locale: "es"
translationKey: "ab-assignment-exposure-selection-bias"
slug: "experimentos-ab-asignacion-exposicion-sesgo"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P170-AB"]
description: "Compara las tasas de activación por asignación y por exposición con un ejemplo de selección posterior al tratamiento."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["experimentos", "ab-testing", "estadistica", "producto"]
---

En un experimento, el 80 % de quienes vieron la nueva pantalla creó un proyecto. En la pantalla anterior lo hizo el 50 %. Parece una mejora de 30 puntos porcentuales, hasta que descubrimos que no todas las personas asignadas llegaron a ver su pantalla y que la proporción expuesta fue distinta en cada grupo.

La asignación y la exposición responden a preguntas diferentes. Vamos a usar recuentos ficticios para ver por qué filtrar a las personas después de la asignación puede cambiar la comparación y qué conviene registrar para investigarlo.

## Asignar no es lo mismo que mostrar

Imaginemos una prueba del onboarding. Una cuenta elegible se asigna a **A** o **B** antes de empezar. La **exposición** se registra si la cuenta llega a ver la pantalla correspondiente. Nuestra métrica es crear un primer proyecto dentro de una ventana definida.

```text
cuentas elegibles → asignación a A o B → ¿llegaron a ver la pantalla?
                         │                            │
                         └─────────→ ¿crearon un proyecto en la ventana?
```

Una persona asignada puede no estar expuesta porque abandona antes, encuentra un error o sigue otro recorrido. Esas situaciones pueden variar por azar, por problemas de instrumentación o porque la propia variante afecta a lo que ocurre después. Saber que alguien no vio la pantalla no nos dice por sí solo cuál de esas explicaciones es correcta.

## Una tabla con todos los casos

Supongamos `100` cuentas asignadas a cada variante. En este ejemplo tenemos resultados completos para todas ellas y cada cuenta pertenece a una sola variante:

| Variante | Expuestas | Activadas entre expuestas | No expuestas | Activadas entre no expuestas |
| --- | ---: | ---: | ---: | ---: |
| A | 80 | 40 | 20 | 0 |
| B | 50 | 40 | 50 | 0 |

Los datos están construidos para ilustrar la selección; no proceden de una aplicación real. Ambos grupos tienen 40 cuentas activadas de 100 asignadas. Pero la exposición es diferente: `80/100` en A y `50/100` en B.

## Primera pregunta: ¿qué pasó entre las cuentas asignadas?

Si comparamos todas las cuentas elegibles según la variante asignada, obtenemos:

```text
A: 40 activaciones / 100 cuentas asignadas = 40 %
B: 40 activaciones / 100 cuentas asignadas = 40 %
diferencia observada B − A = 0 puntos porcentuales
```

Este enfoque se conoce como análisis por **intention to treat**: conserva a las unidades en el grupo al que fueron asignadas. Bajo un diseño aleatorio válido y otros supuestos adecuados, puede ayudar a estimar el efecto de **asignar** cada variante a esa población elegible, incluida la parte que no llega a verla.

El cero de nuestro ejemplo es una diferencia observada en números inventados. No demuestra que el efecto real sea exactamente cero. Un experimento real necesita evaluar incertidumbre, calidad del registro, interferencias y oportunidad de observar el resultado, como vimos en la [entrega sobre experimentos A/B](/posts/experimentos-ab-asignacion-muestra-resultados).

## Segunda pregunta: ¿qué pasó solo entre quienes se expusieron?

Si eliminamos las cuentas que no vieron la pantalla, los denominadores cambian:

```text
A: 40 activaciones / 80 cuentas expuestas = 50 %
B: 40 activaciones / 50 cuentas expuestas = 80 %
diferencia observada B − A = 30 puntos porcentuales
```

Este cálculo describe a las personas expuestas en cada variante. Pero **no basta para afirmar que mostrar B causó una mejora de 30 puntos**. La selección ocurrió después de la asignación y puede haber reunido poblaciones diferentes. Por ejemplo, si para ver B hace falta superar un paso que algunas personas no completan, quienes llegan a verla podrían diferir de quienes llegan a ver A. La tabla por sí sola no dice por qué hay distinta exposición.

Los 30 puntos son una diferencia de proporciones, no un aumento relativo del 30 %. Tampoco se pueden extrapolar sin más de quienes vieron la pantalla al total de cuentas asignadas.

## ¿Significa esto que nunca se puede analizar un subconjunto?

No. Puede haber preguntas útiles sobre una población afectada por una funcionalidad. La clave es definir el criterio y estudiar si la variante puede influir en él. Un criterio medido antes de la asignación plantea problemas distintos de filtrar por algo que ocurre después.

En algunos diseños se registra también qué cuentas del grupo de control **habrían** cumplido un criterio de exposición equivalente bajo la nueva variante. Ese análisis requiere un criterio correctamente definido y verificaciones adicionales; no se obtiene simplemente suponiendo que las personas expuestas en A y B son comparables. Microsoft Research describe el uso y las precauciones de este [análisis por trigger](https://www.microsoft.com/en-us/research/articles/patterns-of-trustworthy-experimentation-post-experiment-stage/).

Conviene comparar recuentos en cada etapa: elegibilidad, asignación, exposición y resultado observado. Un reparto equilibrado en la asignación no demuestra que la instrumentación posterior esté completa. Una diferencia de exposición tampoco es automáticamente un error técnico: puede ser parte del efecto que queremos investigar.

## Resultados ausentes no son automáticamente fracasos

En el ejercicio conocemos el resultado de todas las cuentas. En un producto real puede faltar un evento, una cuenta puede cambiar de identidad o la ventana de conversión puede no haber terminado. Tratar todos esos casos como «no se activó» sin justificarlo puede distorsionar el resultado.

Antes de analizar, define cómo se identifican las unidades, cuándo madura la ventana, qué cobertura tiene la instrumentación y cómo se gestionan los resultados ausentes. La [entrega sobre eventos tardíos y cohortes](/posts/retencion-cohortes-ventanas-eventos-tardios) muestra por qué incluso un informe de una cohorte madura puede cambiar cuando llega información retrasada.

## Reproducir la comparación

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/experiment-exposure-bias) suma los recuentos y calcula ambas tasas. La parte central conserva denominadores distintos:

```python
assigned = exposed + unexposed
activated = exposed_activated + unexposed_activated
assigned_rate = activated / assigned if assigned else None
exposed_rate = exposed_activated / exposed if exposed else None
```

Para ejecutarlo desde el repositorio de ejemplos, sin dependencias externas:

```bash
cd packages/experiment-exposure-bias
python3 exposure.py
python3 -m unittest -v test_exposure.py
```

Las pruebas verifican ambos resultados, denominadores vacíos y recuentos inválidos. El programa no asigna usuarios aleatoriamente, no calcula intervalos y no resuelve resultados perdidos: únicamente reproduce la aritmética de esta tabla.

## Para seguir aprendiendo

- [Microsoft Research: análisis por trigger y población asignada](https://www.microsoft.com/en-us/research/articles/patterns-of-trustworthy-experimentation-post-experiment-stage/), sobre criterios contrafactuales y comprobaciones.
- [Microsoft Research: calidad de datos en experimentos](https://www.microsoft.com/en-us/research/articles/data-quality-fundamental-building-blocks-for-trustworthy-a-b-testing-analysis/), sobre asignación, unidades y registros.
- [Código y pruebas del ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/experiment-exposure-bias).
- [Diseñar un experimento A/B](/posts/experimentos-ab-asignacion-muestra-resultados), la entrega anterior.
