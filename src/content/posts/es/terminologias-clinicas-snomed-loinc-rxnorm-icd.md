---
id: "P128"
title: "SNOMED CT, LOINC, RxNorm e ICD: por qué un nombre no basta para elegir un código"
published: "2026-11-26T12:00:00Z"
locale: "es"
translationKey: "clinical-terminologies-snomed-loinc-rxnorm-icd"
slug: "terminologias-clinicas-snomed-loinc-rxnorm-icd"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P111", "P122", "P126"]
description: "Distingue terminologías y clasificaciones clínicas y practica la selección de candidatos sin inventar códigos."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "terminology", "interoperability", "clinical-nlp"]
---

Una nota menciona «glucosa» y un sistema necesita estructurar esa información. La palabra por sí sola no indica necesariamente qué se midió, con qué método o en qué muestra. Elegir el primer código que contiene el mismo texto puede asociar la nota a un concepto distinto del que se quería documentar.

En la [entrega anterior](/posts/extraccion-clinica-esquema-evidencia-limites) separamos la forma de un dato de su evidencia. Ahora veremos para qué sirven cuatro sistemas de terminología o clasificación y cómo tratar una búsqueda ambigua sin inventar una respuesta.

## Cuatro sistemas para necesidades diferentes

| Sistema | Uso habitual | Pregunta que puede ayudar a responder |
| --- | --- | --- |
| **SNOMED CT** | Terminología clínica con conceptos y relaciones. | ¿Qué concepto clínico se quiere representar con el nivel de detalle disponible? |
| **LOINC** | Identificación de observaciones, pruebas y contenido relacionado. | ¿Qué observación o prueba se solicita o comunica? |
| **RxNorm** | Nombres normalizados y relaciones para medicamentos clínicos, especialmente en el entorno estadounidense. | ¿De qué ingrediente o producto clínico se habla? |
| **ICD** o **CIE** | Clasificación de enfermedades y otros conceptos para usos como estadísticas de morbilidad y mortalidad. | ¿Cómo se clasifica un caso según la versión y las reglas aplicables? |

Las fronteras de esta tabla son orientativas, no una regla que asigne automáticamente un sistema a cada campo. Un mismo proceso puede necesitar varios. Por ejemplo, el nombre de una prueba, el resultado observado y la clasificación de un diagnóstico responden a preguntas distintas.

[SNOMED International](https://www.snomed.org/get-snomed) describe su terminología y sus condiciones de acceso. [LOINC](https://loinc.org/kb/license) identifica observaciones y contenido relacionado. La [National Library of Medicine](https://www.nlm.nih.gov/research/umls/rxnorm/overview.html) documenta RxNorm, y la [OMS](https://icdcdn.who.int/icd11referenceguide/en/html/01.02.04_general-features-of-icd11.html) explica la estructura de ICD-11.

## Concepto, descripción y código no son la misma cosa

Una **descripción** es una forma de nombrar algo; un **concepto** representa un significado dentro de un sistema; un **identificador** permite referirse a ese concepto según las reglas de ese sistema. Puede haber varios nombres asociados a un concepto y una palabra puede tener significados distintos según el contexto.

Además del identificador, conserva el sistema y la versión o edición utilizada. Una cadena de código sin esa información puede ser ambigua o quedar desvinculada de la versión con la que se interpretó. También conviene conservar la mención original, su posición, el método que propuso el enlace y el resultado de la revisión.

```text
«glucosa» en una nota
       │
       ▼
Buscar candidatos en el sistema y versión indicados
       │
       ▼
Comprobar contexto disponible: tipo de prueba, muestra y otros atributos
       │
       ├── varios candidatos plausibles ──► pedir contexto / revisión
       ├── ninguno adecuado ──────────────► conservar como no resuelto
       └── candidato compatible ─────────► revisar antes de usar
```

La búsqueda por sinónimos puede recuperar candidatos útiles, pero similitud textual no demuestra equivalencia clínica. Para una observación, atributos como componente, propiedad, tiempo, sistema o muestra, escala y método pueden ser relevantes; cuáles se necesitan dependen del concepto y del uso. No conviene completar esos atributos a partir de una suposición.

## Terminología y clasificación: una relación que necesita reglas

Una terminología clínica puede representar detalles que no se trasladan uno a uno a una categoría de una clasificación. Un **mapping** relaciona conceptos entre sistemas para un propósito y una versión; puede depender de condiciones adicionales o perder información. Cambiar de sistema no consiste necesariamente en reemplazar una cadena por otra.

La codificación para estadísticas, facturación o intercambio clínico puede estar sometida a reglas y adaptaciones distintas. La versión de ICD adoptada y sus modificaciones nacionales varían según la jurisdicción y el propósito. La existencia de un mapa no elimina la necesidad de comprobar su vigencia, condiciones y uso previsto.

## Laboratorio: dos candidatos inventados

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) incluye un catálogo diminuto con dos identificadores **inventados**: `DEMO-PLASMA` y `DEMO-SERUM`. No son códigos LOINC, SNOMED CT, RxNorm ni ICD. Su única finalidad es mostrar la decisión de abstenerse cuando falta contexto.

```python
CATALOG = (
    {'id': 'DEMO-PLASMA', 'mention': 'glucosa', 'specimen': 'plasma'},
    {'id': 'DEMO-SERUM', 'mention': 'glucosa', 'specimen': 'suero'},
)
VERSION = 'demo-1'


def link(mention, specimen):
    if not isinstance(mention, str) or not (specimen is None or isinstance(specimen, str)):
        return {'status': 'no_candidate'}
    matches = [item for item in CATALOG if item['mention'] == mention
               and (specimen is None or item['specimen'] == specimen)]
    if not matches:
        return {'status': 'no_candidate'}
    if len(matches) > 1:
        return {'status': 'ambiguous', 'candidates': [item['id'] for item in matches]}
    return {'status': 'candidate', 'candidate': matches[0]['id'], 'version': VERSION}
```

Con `link('glucosa', None)` hay dos candidatos y la función devuelve `ambiguous`. Con `plasma` propone un candidato de demostración; con `orina` devuelve `no_candidate`. El resultado `candidate` significa «un candidato coincide con estas dos condiciones de juguete», no «código correcto».

En una terminología real, especificar una muestra puede no ser suficiente para escoger un concepto. El ejemplo tampoco analiza sinónimos, unidades, fechas, negación ni el estado de la mención. No debe usarse para codificar información clínica.

Ejecuta el programa y las pruebas desde la raíz del repositorio de ejemplos:

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/term_linking.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

Las pruebas cubren la ambigüedad, una coincidencia dentro del catálogo ficticio, entradas desconocidas y tipos inesperados. No evalúan la calidad de ningún mapping clínico ni la cobertura de una terminología real.

## La misma consulta puede cambiar al actualizar el catálogo

Para realizar el ejercicio con un tercer candidato, [versioned_candidates.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/versioned_candidates.py) define dos versiones inventadas. En `demo-1`, `glucosa` en `plasma` solo coincide con `DEMO-P-A`; en `demo-2` se añade `DEMO-P-B`, con un método ficticio distinto. Consultar la segunda versión sin especificar método devuelve los dos candidatos y el estado `ambiguous`.

| Consulta | Resultado del catálogo didáctico |
| --- | --- |
| `demo-1`, glucosa, plasma, método desconocido | Un candidato: `DEMO-P-A`. |
| `demo-2`, glucosa, plasma, método desconocido | Dos candidatos: `DEMO-P-A` y `DEMO-P-B`. |
| `demo-2`, glucosa, plasma, `metodo-a` | Un candidato: `DEMO-P-A`. |

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/versioned_candidates.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_versioned_candidates.py' -v
```

La función devuelve la versión consultada junto con los candidatos, rechaza una versión desconocida y no inventa el método si falta. Que en `demo-1` solo hubiese un candidato demuestra únicamente que el catálogo de juguete contenía una coincidencia, no que la información de la nota fuese suficiente. En una aplicación real el catálogo podría estar incompleto, tener términos inactivos o requerir otros atributos y reglas. Las etiquetas `metodo-a` y `metodo-b` no representan métodos clínicos ni códigos reales.

```text
Misma mención + misma muestra
  ├─ demo-1 ──► un candidato dentro del catálogo
  └─ demo-2 ──► dos candidatos ──► conservar ambigüedad
```

En LOINC, el nombre completamente especificado organiza sus atributos principales en componente, propiedad, tiempo, sistema, escala y, cuando corresponde, método. El [manual de LOINC](https://loinc.org/kb/users-guide/major-parts-of-a-loinc-term) explica esos ejes. Este ejercicio usa solo dos atributos inventados y no intenta reproducir el modelo de LOINC. Al actualizar una terminología real, registra la versión anterior y la nueva, revisa los cambios relevantes y vuelve a evaluar enlaces afectados en lugar de suponer que la respuesta anterior sigue siendo apropiada.

## Versiones, licencias y revisión

Antes de integrar una terminología, comprueba la edición, el país o territorio, la licencia, las fuentes incluidas y los usos permitidos. [LOINC publica su licencia](https://loinc.org/kb/license); [SNOMED International](https://www.snomed.org/get-snomed) describe opciones de licencia según el territorio. Las condiciones de otros recursos y de sus fuentes pueden diferir, por lo que deben revisarse en la distribución concreta que se vaya a utilizar.

Un servicio de terminología real debería permitir consultar conceptos activos, versiones y relaciones pertinentes. Aun así, validar que un código existe no demuestra que sea el apropiado para la mención o para una regla de codificación. Para evaluar el enlace, prepara casos revisados por especialistas, incluye menciones ambiguas y mide tanto aciertos como abstenciones y errores.

Como ejercicio, añade una tercera versión ficticia en la que uno de los candidatos deja de estar disponible. Decide cómo conservarías el enlace anterior y cómo señalarías que necesita revisión, sin reemplazarlo automáticamente por el otro candidato. Conserva siempre la mención original y la versión utilizada.
