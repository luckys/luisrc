---
id: "P133"
title: "De FHIR a OMOP: qué conservar al transformar una observación"
published: "2026-11-26T18:00:00Z"
locale: "es"
translationKey: "fhir-omop-observation-etl-lineage"
slug: "fhir-omop-etl-observaciones-trazabilidad"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["P128", "P129", "P130"]
description: "Compara intercambio FHIR e investigación con OMOP y transforma una observación ficticia sin inventar fechas ni conceptos."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "fhir", "omop", "etl"]
---

Una observación FHIR contiene un valor de temperatura, pero no informa de cuándo se tomó. Un ETL necesita una fecha para construir una medición OMOP. Si utiliza la fecha de carga sin indicarlo, el dato resultante parece completo y cuenta una historia que la fuente no contaba.

En las entregas de [FHIR R4](/posts/fhir-r4-recursos-referencias-caso-ficticio) y [terminologías](/posts/terminologias-clinicas-snomed-loinc-rxnorm-icd) vimos cómo representar recursos y conceptos. Ahora compararemos FHIR con **OMOP Common Data Model** y prepararemos una observación ficticia para un posible mapeo, conservando lo que falta para revisión.

## Intercambio e investigación plantean preguntas distintas

**FHIR** define recursos y mecanismos para representar e intercambiar información sanitaria. Un recurso `Observation` puede incluir estado, sujeto, valor, unidad, momento y referencias a otros recursos.

**OMOP CDM**, mantenido por la comunidad OHDSI, propone un modelo común y vocabularios estandarizados para facilitar análisis observacionales sobre fuentes diversas. Sus tablas organizan datos en dominios como personas, condiciones, exposiciones a fármacos y mediciones. La [documentación de OMOP CDM 5.4](https://ohdsi.github.io/CommonDataModel/cdm54.html) describe sus tablas y convenciones.

No existe una traducción universal de `Observation` a una tabla OMOP determinada. Hay que interpretar el concepto y su dominio, el resultado, la unidad, el tiempo y el uso previsto. Una observación FHIR puede representar tipos de información muy distintos; el ETL debe decidir qué reglas aplicar a cada caso.

## Un ETL conserva tanto lo transformado como su origen

```text
Observation FHIR ficticia
  ├── sujeto y fecha efectiva
  ├── código de origen
  └── valor y unidad
             │
             ▼
   staging: comprobar datos y mappings
       ├── datos suficientes y reglas acordadas ──► carga revisada
       └── faltan datos o hay ambigüedad ────────► revisión
             │
             └── conservar procedencia y decisiones
```

En OMOP, las mediciones suelen utilizar conceptos estandarizados y pueden conservar valores de origen en campos como `measurement_source_value`. La [guía de convenciones de OHDSI](https://ohdsi.github.io/CommonDataModel/dataModelConventions.html) distingue esos valores de origen de los conceptos utilizados para análisis estandarizado.

Un código de origen LOINC no es, por sí mismo, un `concept_id` OMOP. Hay que consultar la versión de los vocabularios y relaciones de mapeo pertinentes, revisar el dominio y documentar el resultado. Lo mismo ocurre con las unidades. El identificador especial `0` tiene convenciones en OMOP para conceptos desconocidos o no mapeables, pero no resuelve la falta de fecha, identidad ni el resto de requisitos de una carga.

## La observación de partida tiene información incompleta

Reutilizamos la [observación ficticia](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/fixtures/observation.json) de una entrega anterior. Contiene un sujeto de ejemplo, un código LOINC, `36.5` y la unidad UCUM `Cel`, pero **no contiene `effectiveDateTime`**.

| Información en la fuente | Destino didáctico | Estado en este ejercicio |
| --- | --- | --- |
| Referencia al paciente | `person_id` de staging | Se resuelve solo mediante una tabla ficticia local. |
| Código de origen | `measurement_source_value` de staging | Se conserva; no se asigna concepto estándar. |
| `valueQuantity.value` | `value_as_number` de staging | Se copia solo para el subconjunto admitido. |
| Unidad de origen | `unit_source_value` de staging | Se conserva; no se asigna concepto de unidad. |
| `effectiveDateTime` | `measurement_date` de staging | Falta, por lo que queda `None`. |

El resultado es un **objeto de staging**, no una fila OMOP CDM válida. No contiene todos los campos exigidos, no se ha cargado en una base de datos y los mappings de vocabulario quedan pendientes. Es preferible mostrar ese estado que inventar fecha o conceptos.

## Laboratorio: proyectar sin completar huecos

El [código y las pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) implementan una función para este subconjunto de ejemplo. La función devuelve siempre `needs_review`, incluso cuando recibe una fecha, porque no consulta los vocabularios ni completa los conceptos necesarios.

```python
from datetime import date, datetime
import math


def stage(observation, people):
    reasons = ['standard_concept_unmapped', 'unit_concept_unmapped', 'type_concept_unmapped']
    if observation.get('resourceType') != 'Observation' or observation.get('status') != 'final':
        reasons.append('unsupported_resource_or_status')
    patient = observation.get('subject', {}).get('reference')
    person_id = people.get(patient)
    if person_id is None:
        reasons.append('unknown_patient')

    effective = observation.get('effectiveDateTime')
    measurement_date = None
    if not effective:
        reasons.append('missing_effective_date')
    else:
        try:
            if len(effective) == 10:
                measurement_date = date.fromisoformat(effective).isoformat()
            else:
                parsed = datetime.fromisoformat(effective)
                if parsed.tzinfo is None:
                    raise ValueError('timezone required in example')
                measurement_date = parsed.date().isoformat()
        except (TypeError, ValueError):
            reasons.append('invalid_effective_date')

    quantity = observation.get('valueQuantity', {})
    value = quantity.get('value')
    if 'comparator' in quantity:
        reasons.append('comparator_unsupported')
        value = None
    elif type(value) not in (int, float) or not math.isfinite(value):
        reasons.append('invalid_or_missing_value')
        value = None
    codings = observation.get('code', {}).get('coding', [])
    if len(codings) != 1:
        reasons.append('source_coding_ambiguous')
    source_code = codings[0].get('code') if len(codings) == 1 else None
    source_system = codings[0].get('system') if len(codings) == 1 else None
    return {
        'status': 'needs_review',
        'reasons': reasons,
        'staging': {'person_id': person_id, 'measurement_date': measurement_date,
                    'value_as_number': value, 'measurement_source_value': source_code,
                    'unit_source_value': quantity.get('code')},
        'lineage': {'source_reference': f"Observation/{observation.get('id', '')}",
                    'source_system': source_system, 'effective_original': effective,
                    'status_original': observation.get('status'), 'unit_system': quantity.get('system')},
    }
```

La función conserva la fecha original cuando existe y, para una fecha y hora con zona, toma la fecha expresada localmente en ese valor. Esa es una convención del ejercicio; un proyecto debe definir su política temporal y probar eventos cerca de medianoche y cambios de zona. `effectivePeriod`, fechas parciales y otros tipos necesitan tratamiento explícito, no una conversión improvisada.

## La fecha local y la fecha UTC pueden diferir

Supongamos que la fuente registra un instante con desplazamiento explícito. Extraer la fecha escrita y convertir primero el instante a UTC son operaciones distintas:

| Fecha y hora ficticia en la fuente | Fecha escrita en la fuente | Fecha del mismo instante en UTC |
| --- | --- | --- |
| `2026-01-02T00:30:00+02:00` | 2 de enero | 1 de enero |
| `2026-01-02T23:30:00-05:00` | 2 de enero | 3 de enero |

```text
2026-01-02 00:30 +02:00 ── restar 2 horas ──► 2026-01-01 22:30 UTC
        fecha: 2 enero                            fecha: 1 enero
```

El ejercicio [temporal_policy.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/temporal_policy.py) calcula ambas fechas. Una prueba comprueba que el staging de este artículo utiliza la fecha escrita en el valor original y conserva ese valor en `lineage`; el resultado sigue siendo `needs_review` por los mappings pendientes.

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/temporal_policy.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_temporal_policy.py' -v
```

El ejemplo no decide qué fecha corresponde a una carga clínica real. Esa decisión depende del significado del campo de origen, la zona de interés, los requisitos del análisis y las reglas del ETL. Por ejemplo, la [documentación de Measurement en OMOP 5.4](https://ohdsi.github.io/CommonDataModel/cdm54.html#measurement) explica cómo elegir entre distintas fechas de origen en el contexto de una medición; no basta con sustituir siempre una fecha ausente por la de carga.

Un desplazamiento como `+02:00` tampoco identifica por sí mismo una zona geográfica ni sus reglas históricas de horario de verano. La [definición de `dateTime` de FHIR R4](https://hl7.org/fhir/R4/datatypes.html#dateTime) admite distintas precisiones y exige zona cuando se especifica la hora. Nuestro comparador utiliza `datetime.fromisoformat` para los dos ejemplos y **no es un validador FHIR**: no cubre toda la gramática ni fechas parciales, segundos intercalares o periodos. Si solo existe una fecha sin hora, convertirla a un instante UTC inventaría información.

Si aparece un comparador como `<`, el ejemplo no lo descarta silenciosamente: marca `comparator_unsupported` y no copia el número como si fuera un valor exacto. Tampoco procesa más de un código de origen como si pudiera elegir sin reglas.

Ejecuta las pruebas desde la raíz del repositorio:

```bash
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

Las pruebas cubren fecha ausente, fecha inválida, identidad desconocida, comparador y una fecha de ejemplo. No validan FHIR ni el esquema OMOP completo, no consultan Athena y no prueban que los datos sean clínicamente correctos. El código presupone estructuras de entrada del fixture; un ETL general necesita validación y manejo de errores más amplios.

## Qué puede perderse en la transformación

Aunque un dato llegue a una tabla de destino, pueden perderse detalles si no se diseña el linaje: precisión temporal, zona, estado `preliminary` o `final`, versión del documento, método, referencia al encuentro o matices de una unidad y su sistema. En este ejercicio conservamos solo una parte de esa información en `lineage`; no es un registro completo de procedencia.

Para una carga real, fija versiones de FHIR, OMOP y vocabularios; documenta las reglas de mapping, los registros excluidos y los valores no mapeados. Comprueba integridad referencial y calidad con datos autorizados y revisión del dominio. Las [convenciones de la tabla Measurement](https://ohdsi.github.io/CommonDataModel/cdm54.html#measurement) ayudan a determinar qué datos corresponden a ese dominio.

Como ejercicio, añade una fecha ficticia con zona a una copia del fixture y compara la salida con la original y con la fecha UTC. La fecha aparecerá en staging, pero el resultado seguirá pendiente de conceptos estandarizados. Después identifica qué decisión adicional habría que tomar si la observación estuviera expresada como un periodo y no como una fecha puntual.
