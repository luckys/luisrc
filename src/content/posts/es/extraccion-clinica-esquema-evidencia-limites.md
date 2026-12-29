---
id: "P127"
title: "Extracción clínica estructurada: un JSON válido también puede estar equivocado"
published: "2026-11-25T21:00:00Z"
locale: "es"
translationKey: "clinical-extraction-schema-evidence-limits"
slug: "extraccion-clinica-esquema-evidencia-limites"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P110", "P126"]
description: "Separa validación de esquema, comprobación literal y revisión contextual al estructurar información de una nota ficticia."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "clinical-nlp", "json-schema", "validation"]
---

Un extractor devuelve un JSON bien formado con una temperatura y una cita. Todo parece correcto hasta que se lee la frase completa: «No se registró una temperatura de 36.5 °C». El número aparece literalmente, pero el texto niega que se haya registrado.

En la [entrega anterior](/posts/nlp-clinico-entidades-negacion-tiempo-relaciones) vimos que una entidad necesita contexto. Ahora añadiremos un contrato y una comprobación literal de evidencia para entender qué puede verificar cada capa. El ejemplo usa texto ficticio y no debe emplearse para decisiones asistenciales.

## Forma, evidencia e interpretación son comprobaciones diferentes

Un flujo de extracción puede separar varias preguntas:

```text
Nota ficticia ─► candidato estructurado ─► validar forma
                                               │
                                               ▼
                                   comprobar cita y offsets
                                               │
                                               ▼
                               revisar sujeto, negación y tiempo
                                               │
                                               ▼
                                   aceptar, rechazar o revisar
```

El esquema comprueba tipos y campos. Una coincidencia de evidencia puede demostrar que determinados caracteres aparecen en el documento y que el valor transcrito coincide con ellos. Ninguna de esas comprobaciones demuestra, por sí sola, que la frase afirme el dato, que se refiera a la persona correcta o que esté vigente.

Un modelo NER suele localizar entidades y clasificarlas; un LLM puede proponer directamente una estructura con campos y citas. Ambos necesitan evaluación y controles adaptados a sus errores. Una respuesta con formato válido no demuestra que la extracción sea completa o correcta, independientemente del método utilizado.

## Diseñar un contrato para lo que se sabe y lo que falta

Para una temperatura de ejemplo, podríamos exigir los campos `value`, `unit`, `start`, `end` y `evidence`. `null` puede representar que el extractor no dispone de un candidato. Eso no demuestra necesariamente que el dato no exista en el documento: podría haberlo pasado por alto.

Este fragmento de **JSON Schema** ilustra un objeto cerrado; en una implementación real habría que definir también las alternativas para `null`, los límites y las demás reglas del contrato:

```json
{
  "type": "object",
  "required": ["value", "unit", "start", "end", "evidence"],
  "properties": {
    "value": {"type": "string"},
    "unit": {"enum": ["°C"]},
    "start": {"type": "integer", "minimum": 0},
    "end": {"type": "integer", "minimum": 0},
    "evidence": {"type": "string"}
  },
  "additionalProperties": false
}
```

En JSON Schema, declarar una propiedad no la hace obligatoria: `required` y `additionalProperties` expresan restricciones distintas, como explica la [documentación oficial](https://json-schema.org/understanding-json-schema/reference/object). Una biblioteca como Pydantic puede definir modelos y validaciones en Python, pero sus reglas y configuración también deben comprobarse. El laboratorio siguiente usa comprobaciones manuales y **no ejecuta un validador JSON Schema**.

## Laboratorio: comprobar un valor y su cita

Partimos de esta frase ficticia:

```text
Se registró una temperatura de 36.5 °C.
```

Un candidato compatible con el ejercicio sería:

```json
{"value": "36.5", "unit": "°C", "start": 31, "end": 38, "evidence": "36.5 °C"}
```

Los offsets usan índices de cadena de Python y el intervalo `[start, end)`. La unidad se trata como texto literal de este caso; una aplicación interoperable puede necesitar códigos de unidades, conversiones y reglas adicionales. Una cifra y una unidad no bastan para inferir un diagnóstico ni si un valor es normal.

El [código del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) aplica las siguientes comprobaciones:

```python
import re


VALUE = re.compile(r'[0-9]+(?:\.[0-9]+)?\Z')


def validate(note, candidate):
    if candidate is None:
        return 'unknown'
    if not isinstance(note, str) or not isinstance(candidate, dict):
        return 'reject'
    if set(candidate) != {'value', 'unit', 'start', 'end', 'evidence'}:
        return 'reject'
    value, unit = candidate['value'], candidate['unit']
    start, end, evidence = candidate['start'], candidate['end'], candidate['evidence']
    if not isinstance(value, str) or VALUE.fullmatch(value) is None or unit != '°C':
        return 'reject'
    if type(start) is not int or type(end) is not int or not isinstance(evidence, str):
        return 'reject'
    if not 0 <= start < end <= len(note) or note[start:end] != evidence:
        return 'reject'
    if evidence != f'{value} {unit}':
        return 'reject'
    return 'review'
```

La función rechaza campos adicionales y valores, unidades o citas que no coinciden. También distingue un candidato ausente con `unknown`. Un resultado `review` significa únicamente que se han superado estas comprobaciones literales; no confirma que la afirmación sea clínicamente correcta.

Las pruebas incluyen una frase negada con la misma cifra. El fragmento y el valor coinciden, por lo que la función devuelve `review` aunque la frase niegue el registro. Es un fallo deliberadamente visible del alcance de esta comprobación, no una validación de la temperatura.

```bash
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

Los valores se representan como cadenas para comparar el texto exactamente. En otros contextos, una cifra puede escribirse con coma decimal, un comparador o unidades diferentes. Para soportar esos casos hace falta definir normalización y conservar tanto la forma original como el resultado normalizado; ampliar una expresión regular sin un contrato claro puede introducir errores nuevos.

## Una cita válida puede pertenecer a otra persona

La nota ficticia `Paciente: 36.5 °C. Familiar: 37.2 °C.` contiene dos valores. Si la tarea es revisar el dato del paciente, un candidato que cita `37.2 °C` tiene una coincidencia literal correcta, pero la frase lo atribuye al familiar. Los offsets identifican los caracteres; por sí solos no identifican a la persona.

El ejercicio [review_context.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/review_context.py) prepara un paquete con la nota ficticia completa y el candidato después de comprobar el identificador y la versión **declarados** del documento y de ejecutar la validación literal anterior. Para este ejemplo devuelve `review`, no `accepted`: corresponde a una persona interpretar el contexto y determinar si la cita sirve para la tarea.

```text
Candidato: 37.2 °C ──► cita coincide ──► review
                                             │
Nota completa: Paciente: 36.5 °C. Familiar: 37.2 °C.
                                             └─► el valor citado pertenece al familiar
```

```bash
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_review_context.py' -v
```

Las pruebas muestran también que una versión o un identificador distintos se rechazan aunque los caracteres de la cita sigan coincidiendo. Eso ayuda a detectar una referencia declarada como antigua, pero **comparar dos cadenas no garantiza la integridad ni la procedencia**: el ejercicio confía en los metadatos recibidos y no recupera una versión inmutable de ningún repositorio. La especificación [FHIR R4 sobre Provenance](https://hl7.org/fhir/R4/provenance.html) trata la identificación de versiones y la procedencia de recursos; el objeto del laboratorio no es un recurso FHIR.

El paquete incluye la nota completa para que este ejemplo corto conserve el contexto. Una aplicación real debe decidir qué contexto necesita cada revisor, comprobar sus permisos y evitar exponer información innecesaria en pantalla, registros o servicios externos. La revisión humana necesita criterios y evaluación propios; mostrar el texto tampoco demuestra que se haya interpretado correctamente.

## Qué hace falta antes de usar la extracción

Una revisión útil debe mostrar la fuente completa o suficiente contexto, la versión del documento y la posición citada. Después hay que evaluar si el dato corresponde al sujeto y momento correctos, si está negado o es incierto y si las relaciones y unidades tienen sentido. No se debe sustituir la revisión por el número de citas que coinciden.

Un porcentaje de confianza generado por un modelo tampoco equivale automáticamente a una probabilidad calibrada de corrección. Para interpretarlo hacen falta datos de evaluación apropiados y mediciones de calibración; pueden cambiar entre centros, poblaciones o tipos de nota.

Como ejercicio, cambia la versión declarada de la propuesta sin modificar el texto y comprueba el rechazo. Después considera qué ocurriría si alguien modificase el documento conservando la misma etiqueta de versión: diseña qué repositorio, controles de integridad, permisos y revisión necesitarías antes de aceptar un campo estructurado.
