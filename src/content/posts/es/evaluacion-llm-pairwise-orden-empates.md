---
id: "LLM-EVAL-PAIRWISE"
title: "Evaluación pairwise de LLM: qué cambia cuando invertimos el orden de las respuestas"
published: "2026-11-08T12:00:00Z"
locale: "es"
translationKey: "llm-evaluation-pairwise-order-ties"
slug: "evaluacion-llm-pairwise-orden-empates"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LLM-EVAL-RUBRIC"]
description: "Cómo comparar respuestas por pares, conservar empates y comprobar si el resultado depende del orden de presentación."
author: "Luis Ramírez Calle"
series: "Evaluación de LLM: pruebas, jueces y calibración"
tags: ["llm", "evaluation", "pairwise", "bias"]
---

Dos asistentes responden a la misma pregunta. ¿Cuál responde mejor? Compararlas directamente puede resultar más sencillo que asignar a cada una una nota del 1 al 5. Pero la comparación introduce una nueva pregunta: ¿elegiríamos la misma respuesta si apareciera en segundo lugar?

La **evaluación pairwise** presenta dos candidatos para la misma tarea y pide elegir uno, declarar un empate o indicar que no hay información suficiente. Es una comparación relativa: que A sea preferible a B no demuestra que A sea correcta. Las dos respuestas pueden equivocarse.

En la [entrega anterior](/posts/evaluar-llm-rubricas-evidencia-anotacion) definimos una rúbrica con respaldo y cobertura. Aquí la usaremos para comparar respuestas, registrar empates y explorar el efecto del orden. Los resultados numéricos del artículo son **controles hipotéticos**, no juicios recopilados de personas ni de modelos.

## Comparar dos respuestas con una pregunta concreta

Una aplicación consulta una política ficticia y recibe esta fuente:

> Las copias se conservan 30 días. Solo el equipo de operaciones puede restaurarlas.

El usuario pregunta cuánto duran las copias y quién puede restaurarlas. Dos respuestas son:

- **A:** «Se conservan 30 días y las restaura el equipo de operaciones».
- **B:** «Se conservan 30 días».

Las dos afirmaciones presentes están respaldadas por la fuente, pero B omite quién puede restaurarlas. Si la rúbrica prioriza respaldo y cobertura de los dos puntos, A es la mejor respuesta de este par. Una preferencia por A solo describe esta pregunta y estas respuestas: no demuestra que el sistema que generó A siempre sea mejor.

Antes de presentar los pares, define qué debe considerar el evaluador. Una regla como «elige la mejor respuesta» deja sin resolver si se premia la brevedad, la cobertura o el estilo cuando entran en conflicto. También conviene ofrecer una opción de **no evaluable** si falta la fuente o la pregunta es ambigua. No debe confundirse con empate: «las dos son equivalentes según la rúbrica» es distinto de «no puedo decidir».

## Evaluación individual y comparación por pares responden preguntas distintas

La evaluación individual comprueba cada respuesta frente a una rúbrica. Por ejemplo, marca si una afirmación está respaldada y si cubre los dos puntos solicitados. La comparación por pares pregunta cuál de las dos responde mejor bajo unas prioridades definidas.

| Enfoque | Pregunta | Lo que puede quedar oculto |
| --- | --- | --- |
| Individual | ¿Cumple esta respuesta los criterios? | Dos respuestas pueden recibir la misma etiqueta aunque una sea preferible por un matiz. |
| Pairwise | ¿Cuál de las dos es preferible para esta tarea? | La ganadora puede ser insuficiente si la otra es todavía peor. |

Usarlos juntos permite saber si la preferida también supera un mínimo absoluto. Ese mínimo debe estar definido antes: por ejemplo, que no contradiga la fuente y cubra ambos puntos. No hay que asumir que la preferencia de un juez equivale automáticamente a ese cumplimiento.

## Identidad del candidato y posición son cosas distintas

Para ocultar la identidad de los sistemas presentamos los textos como «primera» y «segunda» respuesta. Guardamos aparte qué candidato ocupa cada posición y repetimos la comparación con el orden invertido:

```text
Presentación 1:  primera = A   segunda = B
Presentación 2:  primera = B   segunda = A
                    │
                    ▼
Convertir «primera/segunda» a A/B
                    │
                    ▼
Comparar identidad, no la posición elegida
```

Supongamos que un evaluador elige siempre la **primera** respuesta. En AB gana A; en BA gana B. Contar dos elecciones de «primera» como si fueran dos victorias del mismo candidato sería un error. La elección cambia con el orden.

El fenómeno se conoce como **position bias** cuando la posición influye en el juicio. El trabajo [Judging the Judges](https://arxiv.org/abs/2406.07791) estudia este efecto en LLM usados como jueces y observa variaciones entre tareas y jueces. No debemos trasladar una cifra de ese estudio a nuestro sistema sin medirlo.

## Un cambio de elección no explica por sí solo su causa

Este conjunto de decisiones es inventado para practicar la conversión entre posición e identidad:

| Caso | Elección en AB | Elección en BA | Identidades elegidas | Lectura |
| --- | --- | --- | --- | --- |
| 1 | primera | segunda | A, A | Estable: A en ambos órdenes. |
| 2 | primera | primera | A, B | Cambia al invertir. |
| 3 | empate | empate | empate, empate | Estable: ambos juicios son empate. |
| 4 | segunda | empate | B, empate | Cambia al invertir. |
| 5 | primera | sin resultado | A, sin resultado | Incompleto; no es un empate. |

De los cuatro pares completos, solo los casos 1 y 3 son estables. La estabilidad de este control es **2/4**, y el caso 5 se informa aparte. Esta cifra describe únicamente los datos inventados de la tabla.

Dos observaciones por par no permiten atribuir la causa de una discrepancia con seguridad. Una persona puede recordar su primera elección, cansarse o interpretar una instrucción de otra manera. Un LLM puede variar entre ejecuciones por su configuración. Además de alternar el orden, planifica repeticiones cuando correspondan, asignación aleatoria o balanceada y análisis por tarea. Invertir ayuda a detectar sensibilidad; no garantiza eliminarla.

## Convertir cada elección a la identidad real

El archivo [pairwise.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/pairwise.py) contiene una función sin dependencias. Recibe la decisión en el orden AB y en el orden BA. `None` significa que no existe un juicio utilizable, no que el evaluador haya elegido empate.

```python
def compare_orders(ab: str | None, ba: str | None) -> tuple[str | None, str | None, str]:
    allowed = ("first", "second", "tie", None)
    if ab not in allowed or ba not in allowed:
        raise ValueError("expected first, second, tie or None")
    ab_map = {"first": "A", "second": "B", "tie": "tie", None: None}
    ba_map = {"first": "B", "second": "A", "tie": "tie", None: None}
    first, swapped = ab_map[ab], ba_map[ba]
    if first is None or swapped is None:
        return first, swapped, "incomplete"
    return first, swapped, "stable" if first == swapped else "unstable"
```

Por ejemplo, `compare_orders("first", "second")` devuelve `("A", "A", "stable")`. En cambio, `compare_orders("first", "first")` devuelve `("A", "B", "unstable")`.

La función presupone que ambas entradas corresponden a la misma pregunta, los mismos textos y el mismo protocolo. En una aplicación real, guarda esos identificadores junto con la versión de la rúbrica, el orden y el estado de cada intento. No emparejes por accidente juicios de preguntas distintas o respuestas regeneradas entre una presentación y otra.

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples):

```bash
PYTHONPATH=packages/llm-evaluation python3 -m unittest discover -s packages/llm-evaluation/tests -v
```

Las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/tests/test_pairwise.py) cubren victorias de A y B, elección de la misma posición en ambos órdenes, empates, cambios y juicios ausentes o inválidos. En la ejecución local con Python 3.12 pasaron **14 pruebas** del laboratorio completo. Los resultados son comprobaciones de código, no evidencia sobre el comportamiento de un juez.

## Cómo resumir una comparación sin esconder lo que falta

Para cada pregunta conserva las dos elecciones originales, su conversión a A/B, el empate explícito y el motivo cuando esté disponible. Después informa por separado:

- Total de preguntas previstas y pares completos.
- Entre los completos, victorias de A, de B, empates estables y casos que cambian al invertir.
- Intentos faltantes, errores y casos no evaluables, con su causa cuando se conozca.
- Rúbrica, versión del evaluador y criterios de desempate o revisión humana.

Decide de antemano cómo agregar casos inestables: por ejemplo, enviarlos a revisión en vez de adjudicar una victoria. Si un juez responde `A` en un orden y `empate` en otro, convertir ese desacuerdo automáticamente en «gana A» oculta información. Tampoco hay que confundir la tasa de estabilidad con precisión: un evaluador puede elegir siempre A por la razón equivocada y ser estable al invertir.

Un porcentaje calculado sobre pocos pares puede cambiar mucho al añadir una pregunta. Si los pares pertenecen a un conjunto elegido a mano, no presupongas que representan las solicitudes reales. La [entrega sobre regression gates](/posts/rag-regression-gates-denominadores-incertidumbre) explica por qué hay que informar denominadores e incertidumbre antes de decidir un despliegue.

## Garantías, costes y alternativas

Comparar ambos órdenes hace visible si la elección cambió en esas presentaciones concretas. No demuestra cuál respuesta es correcta, no identifica la causa del cambio y no garantiza que un evaluador estable carezca de sesgos. Si se usa el mismo evaluador dos veces, la memoria o la repetición pueden influir; registra el procedimiento.

Duplicar juicios aumenta el coste y, en evaluación humana, la carga de trabajo. Una alternativa es balancear el orden entre casos y reservar una muestra para evaluar inversiones, aunque así no se observa el cambio para todos los pares. Otra es evaluar respuestas individualmente con criterios absolutos y usar pairwise solo cuando interesa elegir entre alternativas cercanas. La decisión depende del presupuesto y del riesgo de equivocarse.

## Ejercicio: clasifica cuatro decisiones

Para una misma pregunta, aplica `compare_orders` a estas entradas:

```python
("first", "second")
("second", "second")
("tie", "tie")
(None, "first")
```

Debes obtener, respectivamente, victoria estable de A, cambio de B a A, empate estable y par incompleto con una elección de B en BA. Como extensión, cambia el protocolo para representar explícitamente `not_evaluable` y explica por qué no debe tratarse como `tie` ni como una victoria. Añade pruebas antes de modificar la función.

En la siguiente entrega abordaremos cómo preparar una muestra de calibración humana, conservar desacuerdos y calcular acuerdo sin convertir una cifra en garantía de corrección.

## Referencias

- Zheng y otros, [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685), 2023, consultado el 23 de noviembre de 2026.
- Shi y otros, [Judging the Judges: A Systematic Study of Position Bias in LLM-as-a-Judge](https://arxiv.org/abs/2406.07791), versión 9 de 2025, consultado el 23 de noviembre de 2026.
- [Best practices for the human evaluation of automatically generated text](https://aclanthology.org/W19-8643/), 2019, consultado el 23 de noviembre de 2026.
