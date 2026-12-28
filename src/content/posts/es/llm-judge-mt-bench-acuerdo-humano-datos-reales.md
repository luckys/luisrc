---
id: "LLM-EVAL-MTBENCH"
title: "Comparar un LLM-as-a-judge con personas: qué revelan los votos publicados de MT-Bench"
published: "2026-11-08T15:00:00Z"
locale: "es"
translationKey: "llm-judge-mt-bench-human-votes"
slug: "llm-judge-mt-bench-acuerdo-humano-datos-reales"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LLM-EVAL-JUDGE", "LLM-EVAL-PAIRWISE"]
description: "Un análisis reproducible de juicios humanos y de GPT-4 publicados en MT-Bench, con empates, inconsistencias y denominadores explícitos."
author: "Luis Ramírez Calle"
series: "Evaluación de LLM: pruebas, jueces y calibración"
tags: ["llm", "llm-as-judge", "evaluation", "benchmark"]
---

Un juez automático puede coincidir muchas veces con evaluadores humanos y, aun así, ser difícil de interpretar si no sabemos qué pasó con los casos excluidos. Para verlo con datos reales vamos a comparar votos publicados por personas y por GPT-4 en **MT-Bench**, una colección de preguntas y respuestas de asistentes.

El conjunto público contiene **3.355 votos humanos**. En nuestra comparación, todos encuentran un juicio del modelo para la misma pregunta, turno, pareja de sistemas y conversaciones. En 554 de esos votos el juicio publicado del modelo figura como `tie (inconsistent)`, una categoría que analizaremos por separado. Entre los 2.801 restantes, 2.008 coinciden exactamente con el voto humano: **71,7 % de acuerdo condicionado a esos votos**.

Este análisis utiliza juicios ya publicados. No hemos ejecutado GPT-4 ni contratado evaluadores. Tampoco estamos midiendo la rúbrica de respaldo documental del [artículo anterior](/posts/llm-as-judge-validar-juez-referencias-humanas): aquí se compara la **preferencia entre dos respuestas**, una tarea distinta.

## Qué contiene el conjunto y qué significa un voto

El dataset [lmsys/mt_bench_human_judgments](https://huggingface.co/datasets/lmsys/mt_bench_human_judgments), publicado por los autores de [MT-Bench](https://arxiv.org/abs/2306.05685), reúne preferencias humanas y juicios pairwise publicados de GPT-4. Cada fila identifica una pregunta, un turno, dos sistemas y sus conversaciones, además de un ganador o empate. La tarjeta indica que la mayoría de los anotadores son estudiantes de posgrado con conocimientos en las áreas de las preguntas.

Cada comparación de este artículo cuenta **un voto humano**, no una pregunta independiente. Una misma pregunta o pareja de respuestas puede aparecer en varios votos. Por tanto, 3.355 no es el número de preguntas independientes ni permite calcular la incertidumbre como si todos los votos fueran independientes.

En la recogida descrita en el artículo original, a algunos evaluadores humanos se les mostraron juicios de GPT-4 cuando discrepaban. Esa interacción es relevante al interpretar la independencia entre ambos tipos de juicio. El conjunto es útil para estudiar este protocolo, pero sus resultados no se trasladan automáticamente a otro idioma, dominio o rúbrica.

## Emparejar por contenido y no solo por identificador

Para cada voto humano buscamos un juicio de `gpt4_pair` con la misma pregunta, turno y pareja de sistemas. Después comprobamos que las conversaciones asociadas a cada sistema tengan el mismo hash. Si el orden A/B cambia, primero recuperamos la identidad del sistema: «gana A» en una fila puede ser «gana B» en otra si las posiciones están invertidas.

```text
Voto humano ──► pregunta + turno + pareja ──► juicio publicado
                      │                              │
                      └──── comparar hashes ─────────┘
                                     │
                 ┌───────────────────┴───────────────────┐
                 ▼                                       ▼
      contenido diferente                     contenido coincidente
      o juicio ausente                                  │
                 │                      ┌───────────────┴──────────────┐
                 ▼                      ▼                              ▼
       informar por separado    tie (inconsistent)             decisión comparable
                                informar aparte                 comparar identidades
```

La comprobación encontró coincidencia de hashes de conversación en los 3.355 votos humanos, sin casos ausentes ni diferencias detectadas. El hash compara la representación JSON normalizada de cada conversación, no demuestra que sus afirmaciones sean verdaderas ni que el juez y la persona recibieran exactamente la misma interfaz o las mismas instrucciones.

## Los empates inconsistentes cambian el denominador

El dataset distingue `tie` de `tie (inconsistent)` en los juicios del modelo. Para este análisis conservamos esa distinción: el primero se compara con un empate humano; el segundo se informa aparte porque no queremos tratar una decisión inconsistente como si fuera necesariamente una preferencia estable por el empate.

| Resultado del emparejamiento | Votos humanos |
| --- | ---: |
| Total | 3.355 |
| Sin juicio emparejado | 0 |
| Conversaciones con hashes distintos | 0 |
| Juicio del modelo `tie (inconsistent)` | 554 |
| Votos restantes comparables | 2.801 |
| Coincidencias exactas entre los comparables | 2.008 |

La tasa es `2.008 / 2.801 = 71,7 %`. Los otros 793 votos comparables difieren. No se deben sumar los 554 casos inconsistentes a los aciertos ni eliminarlos del informe: representan **16,5 % de los 3.355 votos** y pueden afectar mucho a la utilidad práctica del juez.

Este criterio de exclusión es una decisión de nuestro análisis. El estudio original puede usar otra definición de acuerdo y otras reglas para empates; por tanto, nuestra cifra no es una réplica directa ni una refutación de la cifra comunicada por sus autores. Cambiar la política de empates cambia la pregunta que responde el porcentaje.

## La matriz muestra dónde discrepan

Para facilitar el recuento, llamamos **primer** y **segundo** sistema a los nombres de cada pareja ordenados alfabéticamente. Estas etiquetas son identidades canónicas para el cálculo: **no describen la posición visual** de las respuestas ante el evaluador.

| Voto humano / juicio del modelo | Primer sistema | Segundo sistema | Empate |
| --- | ---: | ---: | ---: |
| **Primer sistema** | 956 | 157 | 52 |
| **Segundo sistema** | 149 | 867 | 52 |
| **Empate** | 177 | 206 | 185 |

La diagonal suma `956 + 867 + 185 = 2.008`. Por ejemplo, hay 206 votos donde la persona eligió empate y el modelo eligió el segundo sistema. Esta tabla identifica diferencias de etiqueta; no explica por qué ocurrieron ni cuál de los dos juicios es correcto.

## Qué eligieron las personas cuando el juicio publicado fue inconsistente

Los 554 votos excluidos del acuerdo condicionado no tienen por qué ser empates humanos. Si aplicamos el mismo emparejamiento por pregunta, pareja y contenido, sus votos se distribuyen así:

| Voto humano asociado a `tie (inconsistent)` | Votos |
| --- | ---: |
| Primer sistema por nombre canónico | 177 |
| Segundo sistema por nombre canónico | 165 |
| Empate | 212 |
| **Total** | **554** |

Como antes, primero y segundo se refieren al orden alfabético de los nombres, no a la posición que vio la persona. Las tres categorías describen los votos asociados a una salida inconsistente del juez; no convierten esa salida en una predicción de empate ni identifican la causa de la inconsistencia. Siguen siendo votos, con posibles repeticiones de preguntas o parejas.

El [análisis adicional](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/inconsistent_votes.py) reproduce estos conteos desde la proyección guardada y comprueba contenido y orden de la pareja. No descarga datos ni ejecuta un juez nuevo.

## Reproducir el análisis con los datos conservados

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llm-evaluation) incluye una [proyección de los votos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/mtbench-votes.v1.json): identificadores, etiquetas y hashes de conversaciones, sin sus textos. El dataset original está publicado con licencia **CC BY 4.0** y se atribuye a Zheng y colaboradores; consulta la tarjeta y la licencia antes de reutilizarlo.

Desde la raíz del repositorio de ejemplos ejecuta:

```bash
python3 packages/llm-evaluation/mtbench.py
PYTHONPATH=packages/llm-evaluation python3 -m unittest discover -s packages/llm-evaluation/tests -v
```

La primera orden imprime los conteos y la matriz. Las pruebas cubren inversión de posiciones, contenido distinto, caso ausente, juicio duplicado y tratamiento de `tie (inconsistent)`. En la ejecución local pasaron **29 pruebas** del laboratorio completo. El código del análisis está en [mtbench.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/mtbench.py).

La proyección se obtuvo el 24 de noviembre de 2026 con el endpoint público de filas. La revisión del repositorio del dataset era la misma antes y después de descargar. Ese endpoint no expuso una revisión fijada para cada página, así que no podemos garantizar que toda la descarga procediera de esa revisión solo con esa comprobación. Guardamos la huella del JSON bruto temporal y la regla de cálculo de hashes en la proyección, pero no incluimos el archivo bruto con las conversaciones. Para auditarlo desde el origen hay que recuperar los datos originales y verificar su procedencia.

## Qué se puede concluir y qué queda por comprobar

Los datos muestran que, bajo esta regla y sobre estas filas, hay coincidencias y desacuerdos entre votos humanos y juicios publicados de GPT-4. No demuestran una precisión universal del modelo, ni que un juez actual con otro prompt y otra versión obtenga el mismo resultado. Tampoco miden el respaldo de afirmaciones frente a una fuente.

Para evaluar un juez propio haría falta fijar modelo, prompt, parámetros y datos; ejecutar la inferencia; conservar fallos y salidas crudas; y comparar con una referencia humana adecuada a la tarea. Si se cambia el prompt después de ver los resultados, se necesita una muestra independiente para evaluar esa nueva versión.

## Ejercicio: cambia la política de inconsistencias

Ejecuta `python3 packages/llm-evaluation/inconsistent_votes.py` y comprueba el desglose de los 554 votos. Después compara la proporción de empates humanos en ese grupo con la de los 2.801 votos comparables, sin mezclarlos con los empates del juez.

Explica por qué esa comparación descriptiva puede ayudar a decidir qué revisar, pero no identifica por sí sola la causa de la inconsistencia ni proporciona una estimación con votos independientes.

## Referencias

- Zheng y otros, [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685), 2023, consultado el 24 de noviembre de 2026.
- LMSYS, [MT-Bench Human Judgments](https://huggingface.co/datasets/lmsys/mt_bench_human_judgments), licencia CC BY 4.0, consultado el 24 de noviembre de 2026.
- Thakur y otros, [Judging the Judges: Evaluating Alignment and Vulnerabilities in LLMs-as-Judges](https://aclanthology.org/2025.gem-1.33/), 2025, consultado el 24 de noviembre de 2026.
