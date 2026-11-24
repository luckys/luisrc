---
id: "LLM-EVAL-JUDGE"
title: "LLM-as-a-judge: cómo evaluar al modelo que evalúa respuestas"
published: "2026-11-08T14:00:00Z"
locale: "es"
translationKey: "llm-as-judge-evaluating-against-human-reference"
slug: "llm-as-judge-validar-juez-referencias-humanas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["LLM-EVAL-HUMAN-AGREEMENT", "LLM-EVAL-PAIRWISE"]
description: "Diseña un contrato para un juez de LLM y compara sus veredictos con referencias humanas sin ocultar errores o casos sin evaluar."
author: "Luis Ramírez Calle"
series: "Evaluación de LLM: pruebas, jueces y calibración"
tags: ["llm", "llm-as-judge", "evaluation", "testing"]
---

Un modelo responde que las copias de seguridad se guardan 300 días. Un segundo modelo lee la fuente, donde pone 30 días, y decide que la respuesta está respaldada. La evaluación ha producido una etiqueta limpia y una explicación convincente, pero la etiqueta es incorrecta.

Un **LLM-as-a-judge** utiliza un modelo de lenguaje para aplicar criterios de evaluación a otra salida. Puede ayudar a revisar grandes cantidades de texto, pero su resultado también necesita evaluación. La pregunta no es si el juez sabe generar una respuesta bien formada, sino si sus decisiones sirven para la tarea concreta y qué ocurre cuando se equivoca.

En las entregas anteriores preparamos una [rúbrica](/posts/evaluar-llm-rubricas-evidencia-anotacion), comparamos respuestas [por pares](/posts/evaluacion-llm-pairwise-orden-empates) y vimos cómo medir el [acuerdo entre evaluadores](/posts/evaluacion-llm-acuerdo-humano-kappa-calibracion). Ahora construiremos un contrato para el juez y un análisis que no elimine los fallos de formato.

## La tarea del juez debe ser concreta

Usaremos una tarea pequeña: determinar si **una afirmación** está respaldada por una única fuente. El juez recibe el texto de la fuente y la afirmación, junto con una instrucción que define tres etiquetas:

- `supported`: la fuente respalda la afirmación.
- `contradicted`: la fuente la contradice explícitamente.
- `unknown`: la fuente disponible no permite decidir.

En el [artículo de rúbricas](/posts/evaluar-llm-rubricas-evidencia-anotacion) llamamos `unsupported` al segundo caso. Aquí usamos `contradicted` para expresar con más precisión su significado; no implica que todos los usos habituales de `unsupported` signifiquen contradicción.

Para las dos primeras etiquetas pediremos un fragmento literal de la fuente. Para `unknown`, pediremos una cadena vacía. Esta es una convención del laboratorio, no una definición universal. Exigir una cita ayuda a revisar el juicio, pero una cita existente no demuestra que respalde la etiqueta.

```text
Pregunta + fuente + afirmación
            │
            ▼
    Prompt y modelo fijados
            │
            ▼
       Salida del juez
        ┌───┴────┐
        ▼        ▼
 Contrato válido  Error / sin respuesta
        │        │
        ▼        └────────► Registrar fallo
 Comparar etiqueta con referencia
        │
        ▼
 Acuerdos, desacuerdos y cobertura
```

La [plantilla versionada del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/judge-prompt.v1.txt) expresa la rúbrica y el formato esperado. Es un punto de partida didáctico: todavía no hemos ejecutado un modelo con ella ni medido su comportamiento.

## La referencia humana necesita su propio protocolo

Para saber si un juez es útil, prepara una muestra representativa del uso previsto y solicita anotaciones independientes con una rúbrica definida. Conserva las etiquetas originales, los desacuerdos y, si hay adjudicación, la decisión final con su motivo. Una etiqueta adjudicada es una referencia documentada, no una verdad infalible.

Separa las preguntas usadas para ajustar el prompt de las reservadas para la evaluación final. Si cambias instrucciones tras consultar los resultados de test, esa muestra ya ha influido en el diseño. Necesitarás otra muestra independiente para estimar cómo funciona la nueva versión.

Registra también versión y revisión del modelo, prompt exacto, plantilla de entrada, parámetros de generación, fuente y afirmación, fecha y salida cruda. Sin esos datos, una variación del proveedor o del prompt puede confundirse con un cambio en el rendimiento del juez.

El estudio [Judging the Judges](https://aclanthology.org/2025.gem-1.33/) encontró diferencias entre jueces y evaluaciones humanas en las tareas estudiadas, incluso para modelos con buen acuerdo agregado. Ese resultado no permite asignar una precisión general a un modelo distinto ni a nuestro caso de uso.

## Validar el formato antes de comparar etiquetas

El módulo [judge.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/judge.py) valida un veredicto. Reutiliza `reject_duplicates` del [contrato anterior](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/contract.py), que rechaza claves JSON repetidas:

```python
import json
from contract import reject_duplicates

LABELS = ("supported", "contradicted", "unknown")


def parse_judgment(raw: str, source: str) -> tuple[str, str | None]:
    try:
        data = json.loads(raw, object_pairs_hook=reject_duplicates)
    except (json.JSONDecodeError, ValueError):
        return "invalid", None
    if not isinstance(data, dict) or set(data) != {"label", "evidence"}:
        return "invalid", None
    label, evidence = data["label"], data["evidence"]
    if label not in LABELS or not isinstance(evidence, str):
        return "invalid", None
    if label == "unknown":
        if evidence != "":
            return "invalid", None
    elif not evidence.strip() or evidence not in source:
        return "invalid", None
    return "ok", label
```

Por ejemplo, ante la fuente «Son 30 días», la salida `{"label":"supported","evidence":"30 días"}` cumple el contrato. Para saber si la etiqueta es correcta todavía necesitamos la afirmación que se estaba evaluando. El parser no la recibe y, por tanto, no puede decidirlo.

Si un juez entrega texto alrededor del JSON o inventa una cita que no aparece en la fuente, el parser devuelve `invalid`. No repara la salida silenciosamente. Si el producto permite reintentos o limpieza, esas reglas deben fijarse antes de ejecutar el experimento y registrarse por separado.

## Qué ocurre si solo cuentas las salidas válidas

Imagina tres casos **inventados** con una referencia por caso. El juez da una respuesta válida y coincidente en uno, devuelve un JSON inválido en otro y no produce respuesta en el tercero.

| Resultado | Casos |
| --- | ---: |
| Coincidencias entre salidas válidas | 1 de 1 |
| Salidas válidas sobre casos previstos | 1 de 3 |
| Salidas inválidas | 1 |
| Sin resultado | 1 |

Decir «100 % de acuerdo» omitiría que solo se pudo comparar un tercio de los casos. El módulo cuenta por separado `total`, `valid`, `invalid`, `missing` y `matches`. Así se pueden comunicar tanto la cobertura como el acuerdo condicionado a las salidas válidas. No convierte los errores en etiquetas `unknown`.

En una evaluación real también hay que distinguir timeout, interrupción, fallo del proveedor o rechazo de entrada, y analizar qué tipos de casos faltan. Cuando el fallo es más frecuente en preguntas difíciles, los casos válidos pueden dar una imagen demasiado optimista del juez.

## Reproducir los controles del laboratorio

Clona el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples) y ejecuta desde su raíz:

```bash
PYTHONPATH=packages/llm-evaluation python3 -m unittest discover -s packages/llm-evaluation/tests -v
```

Las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/tests/test_judge.py) cubren JSON inválido, claves duplicadas, citas inexistentes, `unknown`, resultados ausentes y etiquetas inesperadas. En la ejecución local con Python 3.12 pasaron **24 pruebas** del laboratorio completo.

Estas pruebas usan cadenas y referencias escritas a mano. No demuestran acuerdo humano-modelo ni la calidad de una inferencia real. Para realizar esa medición aún hacen falta anotaciones humanas documentadas, una ejecución del juez y resultados conservados por caso.

## Una explicación coherente puede acompañar una etiqueta incorrecta

Pedir evidencia o una justificación facilita la revisión, pero no obliga al modelo a razonar correctamente. Comprueba desacuerdos por categoría: una confusión entre `contradicted` y `supported` puede ser más costosa que una abstención innecesaria, dependiendo de la aplicación.

También conviene probar perturbaciones que preserven el significado, cambios de orden en comparaciones pairwise y respuestas largas o persuasivas. La fuente y la respuesta son **datos no confiables**: pueden contener instrucciones que intenten modificar el juicio. El prompt del laboratorio dice que no se sigan, pero esa frase no garantiza resistencia a **prompt injection**.

Si el juez se usa para decisiones relevantes, define qué casos pasan a revisión humana, qué errores bloquean el proceso y cómo se audita una muestra de resultados aceptados. La revisión debe incluir acuerdos aparentes: dos evaluadores pueden coincidir y estar equivocados por la misma razón.

## Ejercicio: encuentra el denominador oculto

Utiliza la prueba `test_compare_includes_invalid_and_missing_in_coverage`. Añade un cuarto caso con una salida válida que no coincida con la referencia y vuelve a ejecutarla.

El resultado esperado es: cuatro casos previstos, dos salidas válidas, una inválida, una ausente y una coincidencia. La cobertura válida será 2/4 y el acuerdo sobre válidas 1/2. Explica por qué estas cifras no bastan para decidir si el juez sirve en producción y qué información adicional pedirías sobre los dos casos no evaluables.

La siguiente entrega abordará pruebas adversariales y regresiones de prompt, manteniendo versiones y resultados anteriores para poder investigar qué cambió.

## Referencias

- [Judging the Judges: Evaluating Alignment and Vulnerabilities in LLMs-as-Judges](https://aclanthology.org/2025.gem-1.33/), 2025, consultado el 24 de noviembre de 2026.
- [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685), 2023, consultado el 23 de noviembre de 2026.
- [LLM-Rubric: A Multidimensional, Calibrated Approach to Automated Evaluation of Natural Language Texts](https://aclanthology.org/2024.acl-long.745/), 2024, consultado el 24 de noviembre de 2026.
