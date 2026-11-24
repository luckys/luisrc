---
id: "LLM-EVAL-HUMAN-AGREEMENT"
title: "Calibrar evaluadores de LLM: qué nos dice el acuerdo y qué no"
published: "2026-11-08T13:00:00Z"
locale: "es"
translationKey: "llm-evaluation-human-agreement-calibration"
slug: "evaluacion-llm-acuerdo-humano-kappa-calibracion"
draft: true
status: "draft"
level: "intermedio"
math: true
prerequisites: ["LLM-EVAL-RUBRIC", "LLM-EVAL-PAIRWISE"]
description: "Diseña una calibración de anotadores, calcula acuerdo observado y kappa de Cohen y conserva los desacuerdos y casos ausentes."
author: "Luis Ramírez Calle"
series: "Evaluación de LLM: pruebas, jueces y calibración"
tags: ["llm", "evaluation", "annotation", "statistics"]
---

Una rúbrica dice que debemos marcar una afirmación como respaldada si la fuente la confirma. Parece claro, hasta que dos evaluadores leen una respuesta que mezcla un dato confirmado con una conclusión implícita. Uno marca «respaldada» y el otro «evidencia insuficiente».

La diferencia no se resuelve escondiendo una de las etiquetas. Puede revelar que la instrucción es ambigua, que falta contexto o que las dos personas han dividido la respuesta en afirmaciones distintas. Antes de usar esas anotaciones para evaluar un LLM o calibrar un juez automático, necesitamos entender esos desacuerdos.

En la [rúbrica de la serie](/posts/evaluar-llm-rubricas-evidencia-anotacion) separamos respaldo y cobertura. Ahora veremos cómo preparar una calibración, emparejar juicios y calcular **acuerdo observado** y **kappa de Cohen**. Las etiquetas y cifras de este artículo son controles inventados para explicar el cálculo; no representan una evaluación realizada con personas.

## Qué significa calibrar a quienes evalúan

Calibrar consiste en practicar la aplicación de unas instrucciones, revisar casos difíciles y aclarar las reglas antes de producir la muestra que se usará para una decisión. No significa obligar a todos a opinar igual: si el documento es ambiguo, esa ambigüedad puede ser una observación útil.

Una secuencia razonable es:

```text
Definir tarea y rúbrica v1
          │
          ▼
Dos evaluadores anotan casos de práctica por separado
          │
          ▼
Comparar etiquetas y revisar desacuerdos
          │
          ▼
Aclarar instrucciones y ejemplos → rúbrica v2
          │
          ▼
Anotar otros casos independientes con v2
          │
          ▼
Medir acuerdo, revisar límites y adjudicar si hace falta
```

La segunda muestra no es la misma práctica repetida. Si cambiamos la rúbrica tras discutir unos casos y medimos solo sobre ellos, las personas ya conocen las respuestas discutidas: el resultado no describe con la misma claridad cómo aplicarán las reglas a casos nuevos. Reserva ejemplos de calibración y evaluación, registra qué versión se aplicó y evita modificar las reglas después de ver el resultado final sin documentarlo.

## Emparejar la misma unidad antes de contar acuerdos

Dos personas deben evaluar **el mismo elemento** con acceso al contexto definido por el protocolo. Para respaldo, la unidad podría ser una afirmación con su pregunta y fuente. Para cobertura, podría ser la respuesta completa. Una etiqueta sobre una frase y otra sobre un párrafo no son directamente comparables, aunque ambas se llamen `supported`.

Guarda un identificador estable por unidad, el texto y la versión de la fuente, la rúbrica y las dos etiquetas originales. Solo después empareja por identificador. Si una persona no anotó un caso, hay un dato ausente; no es una categoría de desacuerdo ni una etiqueta `unknown`. Esta última significa que la persona sí evaluó el caso y la evidencia no permitía decidir según la rúbrica.

Si los evaluadores dividen el texto en unidades diferentes, hay que acordar cómo alinear spans antes de aplicar un coeficiente de clasificación. La función de este artículo presupone unidades ya fijadas: no resuelve ese problema.

## Acuerdo observado: empieza por la tabla

Supongamos diez afirmaciones ficticias y dos categorías: `S` para respaldada y `N` para no respaldada según la definición de una rúbrica concreta. Las personas A y B las etiquetan por separado:

| | B: S | B: N | Total A |
| --- | ---: | ---: | ---: |
| **A: S** | 4 | 1 | 5 |
| **A: N** | 1 | 4 | 5 |
| **Total B** | 5 | 5 | 10 |

En la diagonal hay ocho acuerdos: cuatro `S/S` y cuatro `N/N`. Fuera de la diagonal hay dos desacuerdos. Por tanto, el **acuerdo observado** es:

$$
p_o = \frac{4 + 4}{10} = 0{,}8
$$

El 80 % no significa que el 80 % de las etiquetas sea correcto. Ambas personas podrían compartir una interpretación equivocada o una fuente desactualizada. El acuerdo cuantifica coincidencia en esta muestra, no verdad.

## Kappa de Cohen y el acuerdo esperado por azar

Con dos evaluadores y categorías nominales, **Cohen's kappa** compara el acuerdo observado con un acuerdo esperado bajo un modelo que usa las proporciones de etiquetas de cada evaluador. En nuestra tabla A usa `S` en 5/10 y B también en 5/10. Ambas personas usan `N` en 5/10:

$$
p_e = \left(\frac{5}{10} \times \frac{5}{10}\right) + \left(\frac{5}{10} \times \frac{5}{10}\right) = 0{,}5
$$

La fórmula de kappa sin ponderar es:

$$
\kappa = \frac{p_o - p_e}{1 - p_e} = \frac{0{,}8 - 0{,}5}{1 - 0{,}5} = 0{,}6
$$

La [documentación de scikit-learn](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.cohen_kappa_score.html) define este cálculo y cómo se estima el acuerdo esperado a partir de las distribuciones de ambos evaluadores. `p_e` es una referencia matemática basada en esos márgenes; no demuestra que las personas hayan asignado etiquetas al azar.

Un valor de 1 indica acuerdo completo cuando el coeficiente está definido. Un valor de 0 corresponde al acuerdo esperado por ese modelo; puede ser negativo si el acuerdo observado es menor. No hay un umbral universal que convierta `0,6` en «válido» para cualquier producto: el coste de un desacuerdo, la muestra y las categorías importan.

## Por qué hay que leer kappa junto a la matriz

Kappa depende de las proporciones de etiquetas además del porcentaje observado. Cuando una categoría domina, puede cambiar mucho aunque el acuerdo bruto sea alto. Por eso no publiques una sola cifra: acompáñala con la matriz, los márgenes, el número de casos y ejemplos de desacuerdos.

Si ambas personas usan una única categoría en todos los casos emparejados, `p_o = 1` y `p_e = 1`. El denominador de la fórmula es cero: **kappa no está definido**. No es correcto convertir ese resultado en cero o uno sin explicar que se ha cambiado la definición. El acuerdo observado sí es 100 % para esos casos.

Diez ejemplos también son demasiado pocos para sostener una conclusión general sobre un proceso de anotación. Para tomar decisiones, selecciona una muestra adecuada al uso, documenta cómo se eligió y considera la incertidumbre. Evita eliminar desacuerdos difíciles solo para mejorar el coeficiente: podrían ser precisamente los casos de más riesgo.

## Un cálculo reproducible que informa de los casos ausentes

El laboratorio [agreement.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/agreement.py) recibe dos diccionarios de `id → etiqueta`; `None` representa una anotación ausente. Empareja solo identificadores con dos etiquetas y cuenta el resto como `unpaired`.

```python
from collections import Counter


def agreement(a: dict[str, str | None], b: dict[str, str | None]) -> dict:
    for value in (*a.values(), *b.values()):
        if value is not None and (not isinstance(value, str) or not value.strip()):
            raise ValueError("labels must be nonempty strings or None")
    all_cases = a.keys() | b.keys()
    pairs = [(a[key], b[key]) for key in all_cases
             if key in a and key in b and a[key] is not None and b[key] is not None]
    n = len(pairs)
    result = {"paired": n, "unpaired": len(all_cases) - n,
              "observed": None, "expected": None, "kappa": None}
    if not n:
        return result
    left = Counter(x for x, _ in pairs)
    right = Counter(y for _, y in pairs)
    matches = sum(x == y for x, y in pairs)
    marginal_product = sum(left[label] * right[label] for label in left.keys() | right.keys())
    denominator = n * n - marginal_product
    result["observed"] = matches / n
    result["expected"] = marginal_product / (n * n)
    if denominator:
        result["kappa"] = (matches * n - marginal_product) / denominator
    return result
```

El código calcula la misma fórmula usando conteos enteros para decidir si el denominador es cero. Si no hay pares, no calcula proporciones; si hay pares pero kappa no está definido, conserva el acuerdo observado y devuelve `None` para kappa.

Cada diccionario ya tiene como máximo una etiqueta por identificador. Si importas anotaciones desde CSV o una base de datos, valida antes que no haya duplicados: construir un diccionario directamente podría sobrescribir una fila. El código tampoco comprueba que las etiquetas se encuentren en un vocabulario aprobado ni que las fuentes y versiones correspondan a la misma unidad.

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples):

```bash
PYTHONPATH=packages/llm-evaluation python3 -m unittest discover -s packages/llm-evaluation/tests -v
```

Las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/tests/test_agreement.py) cubren la tabla anterior, casos sin pareja, ausencia de datos, una sola categoría, acuerdo perfecto y desacuerdo completo. La ejecución local con Python 3.12 pasó **19 pruebas** del laboratorio completo. Estas pruebas no incluyen anotadores humanos.

## Resolver desacuerdos sin borrar el proceso

Después de la anotación independiente, una tercera persona o una conversación entre evaluadores puede producir una etiqueta **adjudicada** para usar como referencia. Guarda esa decisión junto a su motivo, pero conserva las etiquetas originales: son necesarias para calcular el acuerdo previo a la discusión y entender cómo se resolvió cada caso.

Una referencia adjudicada también puede equivocarse. Si la evidencia es insuficiente o los expertos discrepan por razones legítimas, puede ser mejor mantener varias interpretaciones o excluir el caso de una decisión concreta, con el motivo registrado. Si se excluye, informa cuántos casos quedaron fuera y por qué.

Kappa sin ponderar trata todas las categorías distintas como desacuerdos iguales. Para una escala ordinal quizá interese un kappa ponderado con pesos justificados; para más de dos evaluadores, datos incompletos o unidades distintas hacen falta otros diseños y medidas. Ninguna alternativa sustituye revisar el protocolo y las discrepancias reales.

## Ejercicio: añade un caso sin pareja

Reproduce la tabla de diez casos de la prueba `test_known_matrix` y añade un identificador `Q11` con etiqueta `S` solo para A. Ejecuta el cálculo.

El resultado esperado conserva **10 pares**, informa **1 caso sin pareja** y mantiene `p_o = 0,8` y `κ = 0,6` sobre esos diez pares. Explica además qué dato necesitarías antes de afirmar que excluir `Q11` no introduce un sesgo: saber por qué falta y examinar si las ausencias se concentran en determinados tipos de caso.

En la siguiente entrega utilizaremos una referencia humana para diseñar la evaluación de un **LLM-as-judge**, distinguiendo los errores de formato de los desacuerdos de contenido.

## Referencias

- [scikit-learn: `cohen_kappa_score`](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.cohen_kappa_score.html), documentación consultada el 23 de noviembre de 2026.
- [Best practices for the human evaluation of automatically generated text](https://aclanthology.org/W19-8643/), 2019, consultado el 23 de noviembre de 2026.
- [Common Law Annotations: Investigating the Stability of Dialog System Output Annotations](https://aclanthology.org/2023.findings-acl.780/), 2023, consultado el 23 de noviembre de 2026.
