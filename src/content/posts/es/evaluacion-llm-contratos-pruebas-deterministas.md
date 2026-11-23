---
id: "P117"
title: "Evaluar respuestas de un LLM: qué pueden detectar las pruebas deterministas"
published: "2026-11-08T10:00:00Z"
locale: "es"
translationKey: "llm-evaluation-deterministic-contracts"
slug: "evaluacion-llm-contratos-pruebas-deterministas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P116", "P095"]
description: "Diseña un contrato comprobable para las respuestas de un modelo y aprende a distinguir un JSON válido de una respuesta correcta."
author: "Luis Ramírez Calle"
series: "Evaluación de LLM: pruebas, jueces y calibración"
tags: ["llm", "evaluation", "testing", "rag"]
---

Un asistente que responde preguntas sobre documentación devuelve una respuesta impecable a simple vista. La aplicación, sin embargo, falla al mostrarla: el último cambio del prompt dejó de pedir el campo `sources` que el cliente necesita para construir los enlaces.

Este fallo se puede detectar sin preguntarle a otro modelo si la respuesta «parece buena». Basta con comprobar el contrato de salida. Lo difícil es recordar qué significa ese resultado: una respuesta con la estructura correcta todavía puede contener información falsa.

Esta es la primera entrega de una serie sobre evaluación de LLM. Partimos de la [evaluación de RAG y sus regression gates](/posts/rag-regression-gates-denominadores-incertidumbre), pero las mismas preguntas se aplican a un asistente sin recuperación de documentos. Aquí aprenderás a definir pruebas deterministas, reproducir una regresión de formato y distinguir estas comprobaciones de una evaluación semántica.

## Una respuesta tiene varios requisitos independientes

Supongamos que una aplicación responde usando documentos identificados como `D1`, `D2`, etc. El cliente espera un objeto JSON con una respuesta no vacía y una lista de identificadores de fuentes no vacía. En esta primera versión, solo se aceptan respuestas con fuentes: la abstención necesitaría un contrato propio.

```text
Salida del modelo
      │
      ▼
¿Es JSON válido y sin claves duplicadas? ── no ──► error de sintaxis
      │ sí
      ▼
¿Cumple el contrato de campos y tipos? ──── no ──► error de esquema
      │ sí
      ▼
¿Las fuentes pertenecen a las permitidas? ─ no ──► referencia desconocida
      │ sí
      ▼
Contrato satisfecho ──► queda por revisar si la fuente respalda la respuesta
```

Cada etapa responde una pregunta distinta. Una fuente existente no demuestra que diga lo que la respuesta afirma. Además, este contrato simplificado no mide seguridad, utilidad ni cobertura de los puntos que el usuario necesita.

Una **evaluación determinista** aplica la misma regla a la misma entrada y obtiene el mismo resultado. Es útil para verificar sintaxis, campos obligatorios, tipos, identificadores permitidos o una operación cuyo resultado exacto conocemos. No convierte en determinista la generación del modelo: solo la comprobación posterior.

## Reproducir una regresión con dos respuestas controladas

Imagina que `D1` contiene la frase «Las copias se conservan 30 días». Para aislar el comportamiento del cliente, usamos estas dos salidas escritas a mano:

```json
{"answer":"Las copias se conservan 30 días.","sources":["D1"]}
```

```json
{"answer":"Las copias se conservan 30 días."}
```

La primera cumple nuestro contrato. La segunda conserva el texto, pero omite `sources`: el cliente no puede mostrar la referencia. Es una **regresión de contrato** si la versión anterior de la aplicación aceptaba el primer formato y el cambio produjo el segundo.

Estas dos cadenas son controles, no capturas de una ejecución de un LLM. Ilustran el fallo sin atribuírselo a un prompt o modelo que no hemos ejecutado. Para demostrar una regresión real del prompt habría que guardar las versiones del prompt, ejecutar ambas con un protocolo fijado y conservar todas las respuestas, incluidos los errores.

## Comprobar JSON, estructura y fuentes permitidas

El laboratorio está en [packages/llm-evaluation](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/llm-evaluation). La implementación usa Python 3.10 o posterior y la biblioteca estándar. El archivo [contract.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/contract.py) contiene la comprobación completa:

```python
import json


def reject_duplicates(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate key")
        result[key] = value
    return result


def evaluate(raw: str, allowed_sources: set[str]) -> list[str]:
    try:
        data = json.loads(raw, object_pairs_hook=reject_duplicates)
    except (json.JSONDecodeError, ValueError):
        return ["json"]
    if (not isinstance(data, dict)
        or set(data) != {"answer", "sources"}
        or not isinstance(data["answer"], str)
        or not data["answer"].strip()
        or not isinstance(data["sources"], list)
        or not data["sources"]
        or any(not isinstance(source, str) for source in data["sources"])):
        return ["schema"]
    if not set(data["sources"]).issubset(allowed_sources):
        return ["unknown_source"]
    return []
```

`object_pairs_hook` permite detectar claves repetidas antes de convertir los pares en un diccionario. La [documentación de Python](https://docs.python.org/3/library/json.html#standard-compliance-and-interoperability) explica que el decoder predeterminado acepta nombres repetidos y conserva el último. Rechazarlos evita que dos componentes interpreten de forma diferente una respuesta como `{"answer":"sí","answer":"no",...}`.

La condición de esquema exige exactamente dos campos y comprueba sus tipos antes de acceder a ellos. La última comprobación compara los identificadores recibidos con los que la aplicación permitió para esa petición. La lista vacía de errores significa **contrato satisfecho**, no «respuesta verificada».

Por ejemplo, `{"answer":"Las copias duran 300 años.","sources":["D1"]}` también supera estas reglas aunque `D1` diga 30 días. La cita existe; la afirmación no está respaldada. Una coincidencia textual tampoco resolvería el problema general: puede haber paráfrasis correctas, negaciones o texto citado fuera de contexto.

## Ejecutar las pruebas y observar qué cubren

Clona el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples) y, desde su raíz, ejecuta:

```bash
PYTHONPATH=packages/llm-evaluation python3 -m unittest discover -s packages/llm-evaluation/tests -v
```

Las [pruebas](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/llm-evaluation/tests/test_contract.py) cubren la respuesta esperada, la ausencia de `sources`, JSON inválido, una fuente desconocida, claves duplicadas y valores vacíos o de tipo incorrecto. En la ejecución local con Python 3.12 pasaron las cinco pruebas; esto verifica esos controles, no el comportamiento de un modelo real ni todos los JSON posibles.

## Qué medir cuando hay errores y respuestas válidas

Si se procesan 100 solicitudes y 80 cumplen el contrato, la tasa es **80/100**, no 80/80. Las 20 que fallaron también forman parte del comportamiento del sistema. Registra por separado errores de parseo, esquema, fuentes, timeouts y fallos de infraestructura; documenta cómo clasificas cada caso y conserva la salida original cuando sea seguro hacerlo.

Después puedes evaluar el contenido de las 80 respuestas estructuralmente válidas. Esa segunda tasa tendrá otro denominador y responde otra pregunta. Conviene comunicar ambas cifras juntas y evitar comparar candidatos si los casos evaluables son distintos sin explicar qué quedó fuera.

La revisión humana permite valorar aspectos que el contrato no captura, siempre con una rúbrica y ejemplos. Un **LLM-as-a-judge** puede ayudar a aplicar una rúbrica a mayor escala, pero también puede equivocarse o mostrar sesgos. El estudio original de [MT-Bench y Chatbot Arena](https://arxiv.org/abs/2306.05685) analiza, entre otros, el sesgo por posición y por longitud. Sus resultados pertenecen a las tareas y modelos estudiados; no garantizan que cualquier juez funcione en nuestro dominio.

## Garantías, alternativas y límites

- **Garantiza en este ejemplo:** que una cadena aceptada tiene los campos, tipos y referencias permitidas por la función.
- **No garantiza:** veracidad, respaldo de la cita, ausencia de información sensible ni calidad para el usuario. Tampoco comprueba permisos de acceso al documento: esa autorización corresponde al sistema que prepara `allowed_sources`.
- **Otra opción:** un esquema JSON validado con una biblioteca permite expresar contratos más amplios y generar errores detallados. Aun así, la validez de esquema no verifica el significado.
- **Para preguntas abiertas:** usa una rúbrica y revisión de una muestra representativa. Una evaluación automática puede complementar esa revisión una vez medida su adecuación, no sustituirla por definición.

En producción también habría que limitar tamaño de entrada, decidir si se permiten campos adicionales, modelar abstenciones y evitar registrar datos sensibles. Estos requisitos dependen del producto y no están implementados en el ejemplo.

## Ejercicio: define un contrato para la abstención

Modifica el laboratorio para permitir que el asistente indique que no hay evidencia suficiente. Define un campo de estado con dos valores: `answered` y `abstained`. Para `answered`, exige respuesta y fuentes; para `abstained`, decide y documenta qué campos deben quedar vacíos.

Añade pruebas para una respuesta válida, una abstención válida y una abstención que incluya una afirmación presentada como respuesta. El ejercicio está terminado cuando cada caso obtiene el resultado esperado y las reglas quedan descritas sin confundir «el modelo se abstuvo» con «era correcto abstenerse».

En la próxima entrega abordaremos cómo construir una **rúbrica** para los aspectos que no caben en un contrato: qué debe observar un evaluador, cómo registrar la evidencia y por qué dos evaluadores pueden discrepar.

## Referencias

- [Python: conformidad e interoperabilidad del módulo JSON](https://docs.python.org/3/library/json.html#standard-compliance-and-interoperability), consultado el 23 de noviembre de 2026.
- [JSON Schema: guía de iniciación](https://json-schema.org/learn/getting-started-step-by-step), consultado el 23 de noviembre de 2026.
- Zheng y otros, [Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena](https://arxiv.org/abs/2306.05685), 2023, consultado el 23 de noviembre de 2026.
