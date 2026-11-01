---
id: "PROMPT-SCHEMA"
title: "Structured outputs: validar JSON antes de usar la respuesta"
published: "2026-10-30T10:00:00Z"
locale: "es"
translationKey: "structured-extraction-schema"
slug: "structured-outputs-json-schema-pydantic-validacion"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["PROMPT-FEW-SHOT", "P022"]
description: "Un contrato con Pydantic y JSON Schema para separar sintaxis, tipos y contenido en las respuestas de un modelo, sin reparar silenciosamente el JSON."
author: "Luis Ramírez Calle"
series: "Prompt engineering y structured outputs: del texto a los datos comprobables"
tags: ["llm", "structured-outputs", "json-schema", "pydantic"]
---

Una respuesta puede ser JSON válido y seguir siendo inutilizable: `{"entities":null}` no permite recorrer una lista de entidades. Otra puede tener la estructura correcta y añadir un campo que la aplicación nunca debería aceptar. Pedir «devuelve JSON» deja demasiadas decisiones sin comprobar.

Necesitamos un contrato ejecutable que establezca qué datos admite la aplicación. En esta entrega lo construiremos con **Pydantic** y generaremos un **JSON Schema** a partir del mismo modelo. Separaremos también ese contrato de la sintaxis del documento recibido y de la verdad de sus afirmaciones.

La [entrega sobre few-shot](/posts/prompt-engineering-few-shot-ejemplos-evaluacion) mostró respuestas bien formadas que omitían entidades. Aquí el objetivo es más acotado: rechazar una respuesta cuya representación no podemos consumir de forma segura y previsible.

## Parsing y validación estructural responden preguntas distintas

El **parsing** transforma una cadena JSON en valores del lenguaje. Comprueba, por ejemplo, que las comillas y las llaves formen un documento admitido por el parser. No sabe que nuestra aplicación necesita una propiedad llamada `entities`.

La **validación estructural** examina esos valores: campos obligatorios, tipos, categorías y límites. Un objeto vacío pasa el parsing; incumple nuestro contrato porque le falta `entities`. Una lista vacía en ese campo sí cumple el contrato.

Después habrá controles que necesitan el documento original, como verificar que una cita aparece literalmente en él. No podemos resolverlos validando solo la forma de la respuesta.

<img src="/assets/visuals/structured-extraction/PROMPT-SCHEMA.svg" alt="La respuesta original pasa por un parser estricto, por el contrato Pydantic y por controles de evidencia. Cada etapa puede rechazarla antes de que la aplicación la use." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## El modelo Pydantic cierra campos y tipos

Este es el contrato completo de datos del laboratorio, en `contract.py`:

```python
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, ValidationError

ShortText = Annotated[str, Field(min_length=1, max_length=120, pattern=r'\S')]
Quote = Annotated[str, Field(min_length=1, max_length=500, pattern=r'\S')]

class Entity(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid')
    type: Literal['PER', 'ORG']
    text: ShortText
    quote: Quote

class EntityExtraction(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid')
    entities: Annotated[list[Entity], Field(max_length=8)]
```

`Literal` limita los tipos a `PER` y `ORG`. No aceptamos `LOC` ni reinterpretamos una categoría desconocida. Los campos no tienen valores por defecto: si falta `quote`, la extracción no se completa inventando una cita.

`extra='forbid'` rechaza propiedades adicionales tanto en la raíz como en cada entidad. Si llega un campo `secret`, no se conserva ni se ignora silenciosamente: el resultado incumple el contrato. Esto facilita detectar un cambio no coordinado en el productor de respuestas.

El modo **strict** evita coerciones admitidas por el modo más permisivo de Pydantic. Validamos los valores obtenidos por nuestro parser mediante `model_validate`. Los detalles del modo estricto dependen de la vía de validación y del tipo, como explica la [documentación de Pydantic](https://docs.pydantic.dev/latest/concepts/strict_mode/); no lo presentamos como una validación semántica.

Los límites de ocho entidades, 120 caracteres para el nombre y 500 para la cita son decisiones de esta tarea pequeña. Si esperamos documentos más grandes, tendremos que revisar también los límites de entrada, generación y evaluación. Ampliar únicamente la lista podría producir respuestas truncadas que nunca llegan a ser JSON válido.

El patrón `\S` exige al menos un carácter que no sea whitespace. No recortamos automáticamente el texto. Una cadena con espacios alrededor puede pasar el schema y fallar después al buscarla literalmente en el documento. Conservar esa diferencia ayuda a detectar cambios introducidos por el modelo.

## Un parser estricto evita ambigüedades antes del schema

En el mismo módulo definimos el parser:

```python
def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('duplicate_json_key')
        result[key] = value
    return result

def reject_constant(_):
    raise ValueError('non_json_constant')

def parse_response(raw):
    if not isinstance(raw, str) or len(raw.encode('utf-8')) > 32768:
        raise ValueError('response_too_large')
    return json.loads(raw, object_pairs_hook=unique_object,
                      parse_constant=reject_constant)
```

El módulo importa `json` de la biblioteca estándar. `object_pairs_hook` recibe los pares de cada objeto antes de construir el diccionario definitivo. Así podemos detectar claves repetidas, incluso dentro de objetos anidados.

Por ejemplo, `{"entities":[],"entities":[]}` podría convertirse en un único campo y perder la evidencia de que había una duplicación. Nuestra política lo rechaza. El schema examina objetos ya parseados y no recupera las claves que un parser anterior haya descartado.

`reject_constant` impide aceptar extensiones como `NaN` o `Infinity`. El límite de 32768 se aplica a bytes UTF-8 de la respuesta original, antes del parsing; el límite del documento de entrada se expresa por separado en code points. Ninguno de los dos equivale al número de tokens.

No eliminamos fences Markdown. Una respuesta encerrada en un bloque de código puede ser cómoda para leer en un chat, pero aquí incumple el protocolo de entrada del parser. Si otra aplicación decide soportar ese envoltorio, conviene implementarlo como transformación explícita y medir también cuántas respuestas dependieron de ella.

## JSON Schema publica el contrato para otros consumidores

Generamos `extraction.schema.json` desde `EntityExtraction.model_json_schema()` y declaramos draft 2020-12. El archivo contiene propiedades obligatorias, referencias a la definición de entidad, límites y `additionalProperties:false` en ambos objetos.

En **JSON Schema**, declarar una propiedad en `properties` no la hace obligatoria. Tampoco prohíbe campos adicionales. Para esas decisiones hacen falta `required` y una política como `additionalProperties:false`, según la [referencia de objetos](https://json-schema.org/understanding-json-schema/reference/object).

Mantener Pydantic como origen reduce el riesgo de editar a mano dos contratos contradictorios. Aun así, exportar el schema no prueba que todos los runtimes reproduzcan cualquier comportamiento del modelo Python. Tenemos tests cruzados con **Ajv** para los fixtures estructurales del laboratorio.

Esos tests comparan valores que ya han superado el parsing estricto. No atribuyen a Ajv el rechazo de claves duplicadas en el texto original: `JSON.parse` por sí solo conserva el último valor para una clave repetida. Esa diferencia pertenece a la etapa anterior.

## Enviar el schema al modelo no activa constrained decoding

Nuestra variante `schema` añade el archivo serializado al mensaje `system`. El modelo lo recibe como texto. Su siguiente token sigue sin estar limitado por una gramática aplicada por el decoder.

**Constrained decoding** es otro mecanismo: limita las continuaciones que el generador admite según reglas implementadas por el runtime. Sus garantías concretas dependen de ese runtime y del subconjunto de schema que soporte. Este laboratorio no lo implementa ni lo evalúa.

Con generación libre, cinco de las ocho respuestas de la variante schema fallaron en parsing. Las otras tres pasaron la estructura y fallaron el anclaje de evidencia. Ninguna quedó aceptada. Añadir el contrato al prompt no sustituyó la validación posterior.

Incluso si un generador asegurara la estructura, un campo `type:"ORG"` podría describir incorrectamente a una persona. El contrato restringe los valores posibles; no determina cuál es el correcto para cada frase.

## Una respuesta rechazada necesita un estado distinto de una extracción vacía

Si el parser falla, no devolvemos `{"entities":[]}` como si el documento no contuviera nombres. El laboratorio devuelve un resultado con `accepted:false`, la etapa y un código de error.

La diferencia evita que un fallo técnico se convierta en una afirmación sobre el documento. En una interfaz podemos mostrar «no se pudo obtener una extracción válida» y permitir revisión. Una extracción vacía aceptada significa algo distinto, aunque todavía pueda contener una omisión semántica.

Tampoco exponemos el error completo de Pydantic a cualquier consumidor. Publicamos un código genérico de violación del schema. Los diagnósticos detallados, si se conservan en otro sistema, necesitan una política de acceso porque pueden contener el texto que intentábamos procesar.

## Recorrido interactivo: revisa la captura conservada

El visor permite comparar los ocho documentos entre variantes, examinar los 18 controles manuales y recalcular las métricas al seleccionar documentos. Es un **replay** de resultados guardados: no ejecuta inferencia ni Pydantic en el navegador. Revisa E04 en few-shot para ver una respuesta aceptada con dos tipos equivocados.

<iframe src="/assets/interactive/structured-extraction/explorer.html" title="Extracción: respuestas, controles y evaluación" width="100%" height="1020" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

[Abre el visor en una pestaña completa](/assets/interactive/structured-extraction/explorer.html) si quieres comparar datos con más espacio.

## Garantías y límites

El contrato limita campos, tipos, tamaños y categorías; el parser añade límites de bytes y rechaza claves duplicadas y constantes no JSON. Estas comprobaciones son deterministas para la entrada y el runtime fijados.

No comprueban por sí solas que una entidad exista en el documento, que su tipo sea correcto o que la extracción esté completa. Tampoco constituyen una política de autorización para ejecutar operaciones. Esas responsabilidades necesitan controles separados.

## Ejercicio: localiza la primera etapa que debe rechazar

Revisa C08, C10 y C16 en `fixtures.json`: un campo extra, claves duplicadas y una lista reemplazada por `null`. Explica por qué uno falla antes de que Pydantic pueda examinar un objeto definitivo.

Después abre C04. Tiene estructura válida y una cita real, pero llama organización a `Ana Ruiz`. ¿Qué condición del schema podría distinguir ese error sin consultar el contenido del documento? La dificultad de responder indica dónde termina la validación estructural.

## Código completo y pruebas

Si aún no tienes el monorepo, clónalo con `git clone https://github.com/luckys/luisrc-blog-examples.git`. Sigue su README para instalar con pnpm y preparar la imagen Docker fijada.

El [contrato Python](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/contract.py), el [JSON Schema generado](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/structured-extraction/extraction.schema.json) y los tests viven en el laboratorio dedicado. Desde su monorepo:

```sh
pnpm --filter @luisrc-examples/structured-extraction test
pnpm --filter @luisrc-examples/structured-extraction test:container
pnpm --filter @luisrc-examples/structured-extraction verify
```

El runtime Python está fijado por digest de imagen. `verify` recalcula schema y validación en memoria y los compara con los archivos conservados. El comando `schema`, en cambio, reemplaza el schema guardado; úsalo cuando estés modificando el contrato, no para verificar una captura histórica. La próxima entrega añade [comprobaciones de citas y sus límites](/posts/structured-outputs-evidencia-citas-anclaje-literal).

## Referencias

- [Pydantic: strict mode](https://docs.pydantic.dev/latest/concepts/strict_mode/).
- [Pydantic: generación de JSON Schema](https://docs.pydantic.dev/latest/concepts/json_schema/).
- [JSON Schema: propiedades, campos requeridos y campos adicionales](https://json-schema.org/understanding-json-schema/reference/object).
