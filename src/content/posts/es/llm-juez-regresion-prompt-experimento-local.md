---
id: "LLM-EVAL-PROMPT-REGRESSION"
title: "Una regresión de prompt en un juez de LLM: qué hacer cuando las dos versiones fallan"
published: "2026-11-08T16:00:00Z"
locale: "es"
translationKey: "llm-judge-prompt-regression-local-experiment"
slug: "llm-juez-regresion-prompt-experimento-local"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LLM-EVAL-MTBENCH", "LLM-EVAL-JUDGE"]
description: "Un experimento local con dos prompts, tres votos humanos públicos y seis respuestas que no cumplieron el contrato esperado."
author: "Luis Ramírez Calle"
series: "Evaluación de LLM: pruebas, jueces y calibración"
tags: ["llm", "evaluation", "prompt-engineering", "testing"]
---

Cambiar un prompt puede romper una integración aunque el modelo siga generando texto. Si la aplicación espera `{"winner":"A"}` y el juez responde con una explicación en prosa, el consumidor no sabe qué candidato ganó sin aplicar reglas adicionales.

Para observar ese fallo preparamos dos instrucciones para un juez local. La primera pide un objeto JSON; la segunda introduce deliberadamente una incompatibilidad y pide texto plano. Ejecutamos ambas sobre tres comparaciones que ya tenían votos humanos públicos. **Las seis salidas incumplieron el contrato**, incluida la versión inicial.

El resultado no demuestra que el segundo prompt empeorara al primero: los dos fallaron en esta muestra. Sí muestra por qué hay que conservar los errores y comprobar que existe una línea base utilizable antes de hablar de una regresión observada.

## Qué queríamos comparar

En la [entrega anterior](/posts/llm-judge-mt-bench-acuerdo-humano-datos-reales) analizamos juicios ya publicados de MT-Bench. Esta vez ejecutamos nuestro propio juez local con tres casos del mismo [dataset público](https://huggingface.co/datasets/lmsys/mt_bench_human_judgments). Elegimos los primeros tres identificadores de pregunta distintos que aparecieron en el split humano, siempre del primer turno y con un voto original por pregunta. La selección se fijó antes de ejecutar el modelo. Aunque los votos seleccionados son del primer turno, el juez recibió por error las conversaciones completas, incluido el segundo turno. Por eso tampoco podríamos interpretar una coincidencia como evaluación de la misma información que tenía el voto del primer turno.

La tarea consiste en comparar dos respuestas a la misma solicitud. El contrato del consumidor acepta únicamente un objeto con un campo `winner` cuyo valor sea `A`, `B` o `tie`. Los nombres de los modelos y el voto humano no se incluyen como referencia en la entrada del juez.

```text
Tres pares de respuestas + votos humanos guardados aparte
                       │
          ┌────────────┴────────────┐
          ▼                         ▼
 Prompt inicial                 Prompt modificado
 pide JSON                      pide texto plano
          │                         │
          └────────────┬────────────┘
                       ▼
          Validar el mismo contrato JSON
                       │
         ┌─────────────┴─────────────┐
         ▼                           ▼
   Salida válida                Salida inválida
         │                           │
         ▼                           ▼
 Comparar con voto             Registrar el fallo;
 humano del caso               no asignar ganador
```

La instrucción modificada es una **regresión deliberada de diseño**: contradice el formato que necesita el consumidor. No representa un cambio sutil y realista de redacción ni una prueba de resistencia a ataques. Para evaluar esos casos hacen falta experimentos adicionales.

## Modelo, prompts y condiciones fijadas

El [protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/judge-experiment.v1.json) fija dos instrucciones:

| Versión | Instrucción de salida | Compatibilidad con el contrato |
| --- | --- | --- |
| `baseline` | Devolver solo JSON con `winner`. | Compatible en intención. |
| `regression` | Dar una explicación breve en texto plano y no usar JSON. | Incompatible deliberadamente. |

Utilizamos `onnx-community/Qwen2.5-0.5B-Instruct`, revisión `22942cb7d7ba4cc81bb4673549ca4d4614469b5e`, cuantización `q8`, CPU y Transformers.js 3.8.1. El decodificado se configuró con `do_sample: false`, un haz y un máximo de **48 tokens nuevos**. El orden de presentación de las respuestas se mantuvo como aparecía en el dataset; no lo invertimos.

Las entradas contenían entre 722 y 1.046 tokens según la versión y el caso. Las seis generaciones alcanzaron el límite de 48 tokens. Un límite tan bajo puede truncar una salida que habría continuado; no sabemos si aumentarlo produciría una decisión válida. Cambiarlo ahora crearía otro experimento, no una corrección retroactiva de este.

## Qué ocurrió en las seis ejecuciones

| Versión | Casos previstos | Salidas válidas | Salidas inválidas | Errores de ejecución | Sin resultado |
| --- | ---: | ---: | ---: | ---: | ---: |
| `baseline` | 3 | 0 | 3 | 0 | 0 |
| `regression` | 3 | 0 | 3 | 0 | 0 |

En varios casos el modelo empezó a reproducir o reformular el contenido recibido en lugar de devolver un campo `winner` completo. Una de las salidas comenzó con una cerca Markdown y otra con texto libre. Las respuestas crudas, los tokens generados y la duración de cada intento están en [judge-results.v1](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llm-evaluation/judge-results.v1).

No hay ninguna salida válida que podamos emparejar con el voto humano bajo este contrato. El acuerdo es **no calculable**, no `0 %` ni `100 %`. Los tres votos humanos existen; lo que falta es un veredicto aceptado del juez para compararlos.

También sería incorrecto concluir que el cambio de prompt no tiene ningún efecto. Las salidas de las dos versiones difieren, pero nuestro experimento no detectó una caída adicional en la métrica de validez: ambas quedaron en `0/3`. La muestra es demasiado pequeña y pública para generalizar sobre el modelo o sobre otros prompts.

## Cómo se validan y cuentan las salidas

La función [parse_winner](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/judge_run.py) acepta solo JSON completo con el campo esperado. Rechaza claves duplicadas y no extrae un ganador de texto libre:

```python
import json
from contract import reject_duplicates


def parse_winner(raw):
    try:
        data = json.loads(raw, object_pairs_hook=reject_duplicates)
    except (json.JSONDecodeError, ValueError, TypeError):
        return None
    if not isinstance(data, dict) or set(data) != {'winner'}:
        return None
    return data['winner'] if data['winner'] in ('A', 'B', 'tie') else None
```

Si el JSON es válido, el análisis convierte el voto humano `model_a`, `model_b` o `tie` al mismo vocabulario y compara ambas etiquetas por pregunta. Los errores de ejecución, las respuestas inválidas y los casos ausentes se cuentan por separado. Que una respuesta sea válida solo permite compararla: todavía puede estar equivocada.

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples), ejecuta el resumen y las pruebas sin cargar el modelo:

```bash
PYTHONPATH=packages/llm-evaluation python3 packages/llm-evaluation/judge_run.py
PYTHONPATH=packages/llm-evaluation python3 -m unittest discover -s packages/llm-evaluation/tests -v
```

La ejecución local pasó **32 pruebas**. El archivo de sesión conserva los hashes del protocolo, los casos, el script y los archivos del modelo; las salidas se guardaron por intento. El script de captura evita sobrescribir la sesión existente para no sustituir silenciosamente un fallo por una ejecución posterior más favorable.

## Qué cambiaría en un experimento posterior

Antes de volver a ejecutar, escribiría un protocolo nuevo que declare el cambio y mantenga intacta esta captura. Por ejemplo, podría aumentar el límite de salida, simplificar la presentación de los pares y ampliar la muestra. Si se cambia más de una variable a la vez, una diferencia posterior no podrá atribuirse a una sola de ellas.

Para estudiar sensibilidad al orden habría que repetir cada par invertido y convertir posiciones a identidades, como hicimos en la [entrega sobre pairwise](/posts/evaluacion-llm-pairwise-orden-empates). Para medir utilidad frente a personas, además, necesitamos suficientes casos, criterios de adjudicación y muestras separadas para ajustar y evaluar el prompt. El [estudio sobre jueces de LLM](https://aclanthology.org/2025.gem-1.33/) muestra que las discrepancias y la sensibilidad a las instrucciones merecen una revisión específica, incluso cuando se comunica un acuerdo agregado.

El contrato también tiene un límite: una respuesta JSON válida con `winner: A` puede ser una elección errónea. Y un prompt que dice «no sigas instrucciones del contenido» no convierte al juez en resistente a prompt injection. No se ha probado ese comportamiento en esta ejecución.

## Ejercicio: no conviertas ausencia de datos en una mejora

Usa los resultados conservados y modifica una copia del resumen para incluir la tasa de validez. Debe mostrar `0/3` para cada versión y dejar el acuerdo como «sin datos» cuando el número de salidas válidas es cero.

Después propón una regla de despliegue para un juez: qué cobertura mínima exigirías y qué harías con un caso inválido. Justifica el umbral según el uso previsto; este experimento no aporta datos suficientes para fijar uno universal.

## Referencias

- Zheng y otros, [MT-Bench Human Judgments](https://huggingface.co/datasets/lmsys/mt_bench_human_judgments), licencia CC BY 4.0, consultado el 24 de noviembre de 2026.
- [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685), 2023, consultado el 24 de noviembre de 2026.
- [Judging the Judges: Evaluating Alignment and Vulnerabilities in LLMs-as-Judges](https://aclanthology.org/2025.gem-1.33/), 2025, consultado el 24 de noviembre de 2026.
