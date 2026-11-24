---
id: "LLM-EVAL-UNIT-ORDER"
title: "Evaluar un juez de LLM: la unidad y el orden importan antes de calcular el acuerdo"
published: "2026-11-08T17:00:00Z"
locale: "es"
translationKey: "llm-judge-unit-order-invalid-results"
slug: "llm-juez-unidad-evaluacion-orden-resultados-invalidos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LLM-EVAL-PROMPT-REGRESSION", "LLM-EVAL-PAIRWISE"]
description: "Un segundo experimento local corrige la unidad evaluada e invierte el orden de las respuestas, pero conserva seis salidas inválidas."
author: "Luis Ramírez Calle"
series: "Evaluación de LLM: pruebas, jueces y calibración"
tags: ["llm", "llm-as-judge", "evaluation", "bias"]
---

Si una persona evalúa la primera respuesta de una conversación y un juez automático ve también un segundo intercambio, sus decisiones pueden basarse en información diferente. Compararlas como si juzgaran exactamente el mismo caso sería engañoso, incluso si ambos devolvieran una etiqueta válida.

Eso es lo que detectamos al revisar el [experimento anterior](/posts/llm-juez-regresion-prompt-experimento-local): seleccionamos votos humanos del primer turno, pero enviamos al modelo las conversaciones completas. Como ninguna respuesta cumplió el contrato, no calculamos acuerdo. Aun así, la diferencia de contexto debía quedar documentada antes de volver a intentarlo.

En esta entrega aislamos el primer intercambio y presentamos los mismos pares en ambos órdenes. Las seis salidas del nuevo juez también fueron inválidas. El resultado enseña un límite importante: invertir posiciones solo permite medir estabilidad cuando disponemos de decisiones interpretables en los dos órdenes.

## Alinear la unidad con el voto humano

Los casos proceden de [MT-Bench Human Judgments](https://huggingface.co/datasets/lmsys/mt_bench_human_judgments), un dataset público de Zheng y colaboradores. Conservamos las tres preguntas y los tres votos del experimento previo: se seleccionó un voto del primer turno para cada una de las primeras tres preguntas distintas encontradas.

En la nueva entrada incluimos únicamente la primera pregunta y la primera respuesta de cada asistente. El script comprueba que ambas conversaciones empiezan con los roles `user` y `assistant`, y que el texto de la primera pregunta coincide. No envía el segundo intercambio ni el voto humano al juez.

```text
Conversación A                 Conversación B
pregunta 1                     pregunta 1
respuesta A1                   respuesta B1
pregunta 2                     pregunta 2
respuesta A2                   respuesta B2
      │                              │
      └────── conservar turno 1 ──────┘
                       │
           ┌───────────┴───────────┐
           ▼                       ▼
     Posición A = A1         Posición A = B1
     Posición B = B1         Posición B = A1
           │                       │
           └──── convertir elección a identidad ────► comparar
```

Este ajuste alinea el texto con la unidad asociada al voto publicado. No reproduce necesariamente la interfaz, instrucciones o contexto completo que recibieron las personas en el estudio original. Por eso incluso una coincidencia futura debería interpretarse dentro de esas diferencias.

## Un protocolo nuevo, varias condiciones nuevas

Fijamos [el protocolo v2](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/judge-experiment.v2.json) después de observar los fallos de v1. Cambiamos a `onnx-community/Qwen2.5-1.5B-Instruct`, revisión `d54957e3af1be04546436e874a60fe386041b244`, `q8` en CPU, con un máximo de **16 tokens nuevos**. Pedimos exactamente `A`, `B` o `tie`, sin explicación, y ejecutamos cada pregunta con los órdenes `AB` y `BA`.

La validación acepta esas tres etiquetas después de retirar espacios al principio y al final. Una respuesta como `The final answer is A` no satisface este contrato, aunque una persona pueda leer una preferencia en ella. Una regla de extracción más flexible es posible, pero habría que definirla y evaluarla de antemano; aplicarla solo cuando conviene cambiaría la prueba después de ver los datos.

V2 no es una comparación controlada de una sola variable con v1: cambiaron el modelo, la entrada, el contrato, el límite de salida y el orden. Tampoco es una muestra de test nueva: reutilizamos los tres casos públicos después de conocer el fallo anterior.

## Qué devolvió el juez

Las seis ejecuciones terminaron sin error técnico, pero ninguna devolvió una etiqueta que cumpliera el contrato. Todas alcanzaron el límite de 16 tokens generados. Las entradas tuvieron entre 343 y 599 tokens.

| Resultado | Cantidad |
| --- | ---: |
| Decisiones previstas: 3 preguntas × 2 órdenes | 6 |
| Salidas válidas | 0 |
| Salidas inválidas | 6 |
| Errores de ejecución o resultados ausentes | 0 |
| Preguntas con dos decisiones válidas | 0 |

En un caso la salida incluía una frase con `A`; en otros empezó a reformular contenido o a producir más texto. Las [capturas individuales](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llm-evaluation/judge-results.v2) conservan la salida cruda, tokens generados y duración de cada intento. El [archivo de sesión](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/judge-results.v2/session.json) registra las huellas del protocolo, los casos, el script y los archivos del modelo.

No hay un porcentaje de acuerdo humano-modelo calculable: el denominador de decisiones válidas es cero. Tampoco hay una tasa de estabilidad por inversión calculable: ninguna pregunta tiene dos decisiones válidas. En ambos casos, `0` elementos comparables significa **sin datos para la tasa**, no `0 %` de acuerdo o estabilidad.

Llegar al límite de tokens no identifica por sí solo la causa del fallo. Podría influir el límite, la presentación, la capacidad del modelo u otra condición. La captura solo permite afirmar qué ocurrió bajo este protocolo.

## Normalizar una elección antes de compararla

Si la primera presentación muestra el candidato original A en la posición A, una elección `A` significa `model_a`. Al invertir, la posición A contiene `model_b`. El módulo [judge_v2.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/judge_v2.py) normaliza esa diferencia:

```python
def normalize(choice, order):
    if order not in ('AB', 'BA') or choice not in ('A', 'B', 'tie'):
        raise ValueError('invalid choice or order')
    if choice == 'tie':
        return 'tie'
    return {'AB': {'A': 'model_a', 'B': 'model_b'}, 'BA': {'A': 'model_b', 'B': 'model_a'}}[order][choice]
```

Si el juez elige `A` en AB y `B` en BA, ha preferido el mismo candidato original en ambas presentaciones. Si elige `A` en las dos, ha elegido candidatos distintos. Un par válido con resultados distintos señala sensibilidad observada en ese par; no demuestra, por sí solo, la causa del cambio.

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), reproduce el resumen sin volver a cargar el modelo:

```bash
PYTHONPATH=packages/llm-evaluation python3 packages/llm-evaluation/judge_v2.py
PYTHONPATH=packages/llm-evaluation python3 -m unittest discover -s packages/llm-evaluation/tests -v
```

Las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/tests/test_judge_v2.py) cubren la etiqueta exacta, la inversión de identidades, casos ausentes y duplicados. Pasaron **36 pruebas** del laboratorio completo. El resumen informa `paired: 0` y `stable: 0`; no calcula una división sobre cero.

## Cómo diseñar el siguiente intento

El siguiente experimento debe conservar estas dos capturas y fijar antes de ejecutar qué variable cambia. Por ejemplo, con el mismo modelo y los mismos casos se podrían contrastar dos límites de salida; esa comparación estudiaría el efecto de ese cambio bajo condiciones concretas, no resolvería por sí sola el sesgo de posición ni la calidad semántica.

Una vez que existan salidas comparables, conviene informar la cobertura y las decisiones por caso junto al acuerdo con las referencias. Para una evaluación general hacen falta más preguntas, selección adecuada a la población de uso y datos independientes de los utilizados al ajustar el protocolo. El trabajo [Judging the Judges](https://arxiv.org/abs/2406.07791) estudia la sensibilidad a la posición en jueces de LLM; sus resultados no garantizan que el mismo efecto aparezca con nuestro modelo o muestra.

## Ejercicio: interpreta una inversión hipotética

Para una pregunta, imagina que el juez devuelve `B` en AB y `A` en BA. Utiliza `normalize` para averiguar qué candidato original ganó en cada presentación. El resultado esperado es `model_b` en ambas. Ahora cambia el segundo resultado a `B`: el ganador pasa de `model_b` a `model_a`.

Explica por qué el primer par es estable según la identidad y por qué eso no demuestra que la elección coincida con la persona ni que sea correcta. Añade ambas situaciones a una prueba antes de modificar la función.

## Referencias

- Zheng y otros, [MT-Bench Human Judgments](https://huggingface.co/datasets/lmsys/mt_bench_human_judgments), licencia CC BY 4.0, consultado el 24 de noviembre de 2026.
- Shi y otros, [Judging the Judges: A Systematic Study of Position Bias in LLM-as-a-Judge](https://arxiv.org/abs/2406.07791), versión 9 de 2025, consultado el 24 de noviembre de 2026.
- Zheng y otros, [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685), 2023, consultado el 24 de noviembre de 2026.
