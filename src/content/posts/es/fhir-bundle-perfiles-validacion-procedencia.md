---
id: "P130"
title: "Validar FHIR R4: bundles, perfiles y lo que un validador no puede demostrar"
published: "2026-11-26T14:00:00Z"
locale: "es"
translationKey: "fhir-r4-bundle-profile-validation-provenance"
slug: "fhir-bundle-perfiles-validacion-procedencia"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["P022", "P128", "P129"]
description: "Valida un bundle ficticio y una observación frente a un perfil R4, interpreta las advertencias y distingue conformidad de corrección clínica."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "fhir", "validation", "interoperability"]
---

Un `Bundle` contiene seis recursos FHIR y todas las referencias que nuestra función local comprueba parecen resolver. ¿Es suficiente para intercambiarlo con otro sistema? Todavía no sabemos si los recursos satisfacen las reglas del estándar ni las restricciones que ambos sistemas han acordado.

En la [entrega anterior](/posts/fhir-r4-recursos-referencias-caso-ficticio) construimos un caso ficticio y comprobamos algunas referencias. Ahora lo pasaremos por el validador oficial de FHIR, añadiremos un perfil sencillo y observaremos qué ocurre cuando un recurso incumple una restricción. No hay datos de pacientes reales.

## El tipo de bundle cambia las reglas

Un **Bundle** agrupa entradas, pero su campo `type` indica el propósito del conjunto. No son intercambiables:

| Tipo | Uso general |
| --- | --- |
| `collection` | Reúne recursos sin declarar que cada entrada sea una operación HTTP. |
| `document` | Representa un documento FHIR con reglas específicas, incluida una `Composition` al inicio. |
| `transaction` | Agrupa operaciones para que un servidor las procese como transacción. |
| `batch` | Agrupa operaciones que se procesan de manera independiente. |
| `searchset` | Transporta resultados de una búsqueda y metadatos asociados. |

Nuestro fixture es una `collection`: no estamos enviando una transacción a un servidor. Cambiar el texto a `transaction` no crea automáticamente las instrucciones de cada entrada. La [especificación R4 de Bundle](https://hl7.org/fhir/R4/bundle.html) define los tipos y reglas de sus entradas.

## Un perfil añade restricciones a los recursos base

Un **perfil** describe cómo se utiliza o restringe un recurso para un contexto de intercambio. Puede hacer obligatorio un elemento que en el recurso base era opcional, restringir valores o definir otras condiciones compatibles con las reglas de FHIR. Su definición es un recurso `StructureDefinition`.

En el [perfil ficticio del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/fixtures/observation-profile.json) añadimos dos restricciones a `Observation`:

```json
"differential": {
  "element": [
    {"id": "Observation", "path": "Observation"},
    {"id": "Observation.status", "path": "Observation.status", "fixedCode": "final"},
    {"id": "Observation.subject", "path": "Observation.subject", "min": 1}
  ]
}
```

Es un fragmento del perfil completo: `fixedCode` fija el estado a `final` y `min: 1` exige un sujeto. Son decisiones inventadas para la práctica, no recomendaciones universales para todas las observaciones. La [guía de perfiles de FHIR R4](https://hl7.org/fhir/R4/profiling.html) describe cómo se expresan las restricciones.

Una declaración de perfil en los metadatos de un recurso es una afirmación sobre conformidad, no una prueba de que el recurso cumpla. Hay que evaluar la instancia contra la definición y las dependencias correctas.

## Ejecutar el validador y un control negativo

Usamos el [validador CLI oficial](https://github.com/hapifhir/org.hl7.fhir.core), versión **7.0.7**, con Java Temurin **17.0.21.1** y FHIR **4.0.1**. El SHA-256 del JAR utilizado fue `f9beb1ebb8f625aee3296200ca7b47aec67385550225a4d8797acd6b8be9c797`. La huella identifica el archivo usado en esta ejecución; por sí sola no acredita su origen.

Desactivamos el servidor de terminología con `-tx n/a`. El validador cargó paquetes FHIR y terminológicos para la ejecución, pero una comprobación informó que no podía validar `text/plain` sin servidor de terminología. Por tanto, el resultado **no demuestra que se hayan validado todos los códigos o bindings**.

```text
Bundle collection ──► validador base R4 ─────────────► OperationOutcome
Observación final ──► validador + perfil de ejemplo ─► OperationOutcome
Observación preliminary ─► mismo perfil ──────────────► error esperado
```

Desde la raíz del [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records), con una JVM compatible y el JAR ya descargado de la distribución oficial, sustituye `VALIDATOR_JAR` por su ruta:

```bash
java -jar VALIDATOR_JAR packages/clinical-records/fixtures/fhir-case.json -version 4.0.1 -tx n/a -output /tmp/fhir-bundle-outcome.json
java -jar VALIDATOR_JAR packages/clinical-records/fixtures/observation-example.json -version 4.0.1 -tx n/a -ig packages/clinical-records/fixtures/observation-profile.json -profile https://fhir.example.invalid/StructureDefinition/demo-observation -output /tmp/fhir-profile-outcome.json
java -jar VALIDATOR_JAR packages/clinical-records/fixtures/observation-invalid.json -version 4.0.1 -tx n/a -ig packages/clinical-records/fixtures/observation-profile.json -profile https://fhir.example.invalid/StructureDefinition/demo-observation -output /tmp/fhir-negative-outcome.json
```

La última observación cambia únicamente `status` de `final` a `preliminary`. La URL del perfil usa `.invalid` como identificador ficticio; el perfil se carga desde el archivo local con `-ig`. El validador puede necesitar descargar o recuperar de caché paquetes de FHIR. Para resultados reproducibles hay que registrar también las versiones de esas dependencias y la configuración de terminología.

## Qué devolvió esta ejecución

| Entrada y configuración | Errores | Advertencias | Información |
| --- | ---: | ---: | ---: |
| Bundle, reglas base R4 | 0 | 8 | 1 |
| Observation `final`, perfil ficticio | 0 | 3 | 0 |
| Observation `preliminary`, mismo perfil | 1 | 3 | 0 |

El control negativo informó que `Observation.status` tenía `preliminary` cuando el perfil fijaba `final`. Las advertencias incluyen recomendaciones sobre narrativa y, para la observación, sobre `performer` y `effective[x]`. El mensaje informativo del bundle señala la comprobación de terminología que no pudo realizarse sin servidor.

Los tres informes [OperationOutcome](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records/fixtures/fhir-validation) se conservaron junto a los fixtures. Contienen rutas locales de aquella ejecución. Las pruebas Python comprueban que la observación es la del bundle, que el control cambia solo el estado y que los informes guardados contienen esos resultados; **no vuelven a ejecutar el validador**.

## Leer una incidencia, no solo contar errores

En FHIR R4, cada entrada `issue` de un [OperationOutcome](https://hl7.org/fhir/R4/operationoutcome.html) incluye gravedad y código; también puede incluir detalles y expresiones que señalan elementos relacionados. La gravedad permite priorizar la lectura, pero el significado concreto requiere revisar el mensaje y el contexto de la ejecución.

En nuestros informes hay dos casos que ilustran esa diferencia:

| Informe | Gravedad y ubicación | Qué indica el mensaje guardado |
| --- | --- | --- |
| Observación `preliminary` contra el perfil | `error`, `Observation.status` | El valor no coincide con `final`, fijado por el perfil ficticio. |
| Bundle base con terminología desactivada | `information`, `DocumentReference.content[0].attachment.contentType` | El validador indica que no pudo validar `text/plain` sin servidor de terminología. |

En el segundo caso, `information` no es evidencia de que se haya validado el código. Es el contenido del mensaje y la configuración `-tx n/a` lo que permite identificar la comprobación omitida. No todas las incidencias informativas significan lo mismo; conviene conservar el informe y la configuración en lugar de decidir solo por la gravedad.

El script [outcome_delta.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/outcome_delta.py) compara los dos informes del perfil agrupando incidencias por gravedad, código y expresiones. El resultado guardado añade un `error` de tipo `value` para `Observation.status` y no elimina incidencias de esos grupos. El recuento conserva duplicados; la comparación **no incluye el texto de los detalles**, por lo que dos mensajes distintos con la misma clave quedarían agrupados.

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/outcome_delta.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_outcome_delta.py' -v
```

Este análisis vuelve a leer capturas existentes: no ejecuta el validador ni demuestra qué ocurriría con otro perfil o paquete. Tampoco es un lector completo de OperationOutcome ni establece por sí solo si un recurso debe aceptarse. Para revisar una incidencia hay que consultar el informe original, sus detalles y las reglas aplicables; los detalles o diagnósticos de sistemas reales pueden contener información sensible.

Un resultado sin errores no equivale a ausencia de advertencias ni verifica que el contenido sea clínicamente cierto. La observación validada por separado incluye referencias relativas; esta ejecución no demuestra que se resuelvan en un servidor real ni que todos los recursos correspondan al mismo episodio.

## Terminologías, unidades y procedencia

Un **terminology binding** relaciona un elemento codificado con un conjunto de valores bajo una fuerza de binding determinada. Verificar un código puede requerir paquetes y servicios de terminología apropiados; que una herramienta no pueda consultarlos no convierte la comprobación omitida en un éxito. La [documentación de terminologías de FHIR R4](https://hl7.org/fhir/R4/terminologies.html) detalla estos conceptos.

Para cantidades, una representación puede incluir valor, unidad visible, sistema y código de unidad, por ejemplo de **UCUM** cuando corresponda. Hay que distinguir validar la forma y el código de interpretar si la medición, la conversión o el contexto son correctos. En este caso no hemos añadido una cantidad ni validado UCUM.

La **procedencia** registra información sobre cómo se creó o modificó un recurso, quién participó y qué fuente se utilizó, entre otros elementos. FHIR dispone del recurso [Provenance](https://hl7.org/fhir/R4/provenance.html). Una referencia de procedencia puede ayudar a localizar una nota, pero no sustituye una cita verificable, la versión del documento ni la revisión de si el texto respalda la afirmación.

Como ejercicio, elimina `subject` de una copia de la observación y vuelve a validarla contra el perfil. Predice qué restricción debería fallar y conserva el nuevo informe junto con la versión del validador y de sus paquetes. Después revisa una advertencia y decide, para una integración concreta, qué información necesitarías para resolverla.
