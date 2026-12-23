---
id: P021-IF-MATCH
title: 'Un PUT idempotente puede sobrescribir el trabajo de otro cliente'
published: 2026-12-08T00:00:00Z
locale: es
translationKey: http-put-if-match-lost-update
slug: http-put-if-match-actualizaciones-perdidas
draft: true
status: draft
level: intermedio
prerequisites: [P021, P008]
description: 'Reproduce dos escrituras concurrentes por HTTP y usa ETag e If-Match para detectar una representación obsoleta.'
author: 'Luis Ramírez Calle'
series: 'Diseño de APIs y seguridad web: contratos, identidad y permisos'
tags: [http, api, concurrencia, etag]
---

Dos personas abren el mismo pedido. Una cambia su etiqueta; la otra cambia el importe. Ambas reciben una respuesta `200` al guardar, pero la etiqueta vuelve a su valor anterior. El segundo cliente escribió una representación completa que había leído antes del cambio de su compañero.

El método `PUT` es idempotente según HTTP, pero esa propiedad no impide esta pérdida. La idempotencia compara el efecto de repetir una misma petición con el efecto de aplicarla una vez. Aquí hay dos peticiones diferentes, construidas a partir de una copia común y antigua.

## Dos PUT correctos pueden producir una actualización perdida

La representación inicial de nuestro pedido ficticio es:

```json
{"label":"Original","amountMinor":1000}
```

El cliente A cambia la etiqueta a `Urgente`; B quiere cambiar el importe a `1500`. Cada cliente modifica su copia y envía el documento completo con PUT:

```text
                  servidor                         cliente A                 cliente B
GET               Original, 1000 ─────────────────→ lee v1
GET               Original, 1000 ─────────────────────────────────────────→ lee v1
PUT de A          Urgente, 1000  ←────────────────  etiqueta = Urgente
PUT de B          Original, 1500 ←────────────────────────────────────────  importe = 1500
```

El segundo PUT incluye `Original` porque B no había visto la edición de A. La escritura satisface la forma de la petición, pero descarta la primera decisión. Repetir el PUT de B mantendría el mismo estado final en este ejemplo; esa repetición no recuperaría el valor perdido.

El [experimento descargable](/assets/laboratorios/http-if-match.zip) ejecuta las peticiones en ese orden contra un servidor local. Ambas escrituras responden 200 y el estado final es `Original, 1500`. La secuencia se programa deliberadamente; no depende de ganar una carrera temporal ni pretende representar todas las posibles intercalaciones.

## Una precondición detecta que la copia ha quedado obsoleta

En la variante condicional, cada GET devuelve una etiqueta fuerte, por ejemplo `ETag: "v1"`. Cada cliente envía después `If-Match: "v1"`. La primera escritura cambia el estado y la versión; la segunda encuentra una etiqueta que ya no coincide y recibe `412 Precondition Failed`.

```text
A y B leen "v1"
A: PUT + If-Match "v1" → 200; estado Urgente, 1000
B: PUT + If-Match "v1" → 412; el servidor no aplica su PUT
B: GET                  → estado Urgente, 1000 y nueva etiqueta
B: combina y hace PUT   → 200; estado Urgente, 1500
```

La [RFC 9110, sección 13.1.1](https://www.rfc-editor.org/rfc/rfc9110.html#section-13.1.1), define `If-Match` y exige comparación fuerte para esa condición. También contempla circunstancias en las que el servidor puede responder con éxito si puede determinar que la operación ya se aplicó. Nuestra demo siempre responde 412 para una etiqueta obsoleta; no implementa esa alternativa.

La relectura detecta la diferencia, pero no decide qué cambios son compatibles. Aquí el experimento combina automáticamente la etiqueta actual con el importe deseado porque sabemos que afectan a dos campos distintos. Si ambos clientes modifican el importe, la decisión puede requerir una regla de dominio o preguntar a una persona. Reenviar sin pensar el documento antiguo con la etiqueta nueva volvería a perder el cambio.

[Compara las dos trazas archivadas](/assets/interactive/http-if-match/explorer.html). El visor muestra los códigos y los estados obtenidos en peticiones HTTP locales; cambiar la opción no contacta con el servidor ni vuelve a ejecutar el experimento.

## La comparación y la escritura deben formar una sola operación

Este servidor guarda el pedido en memoria y, después de leer y validar el cuerpo, compara la etiqueta y asigna el nuevo estado sin ceder el control entre ambas operaciones síncronas. Esa propiedad depende del diseño de esta demo y de que exista un solo proceso. Poner el mismo código detrás de varios procesos con copias independientes no coordinaría sus escrituras.

En una base de datos compartida, una estrategia es actualizar con una condición de versión dentro de una operación atómica, por ejemplo `UPDATE ... WHERE id = ? AND version = ?`, e interpretar cero filas modificadas según el contrato. También hay que distinguir un recurso ausente de un conflicto si la API promete respuestas diferentes. Leer la versión en una consulta y escribir más tarde en otra, sin protección, deja abierta una ventana para otra modificación.

El validador fuerte debe cambiar cuando cambien los datos de la representación correspondiente. Si hay representaciones distintas según idioma, compresión u otros criterios, la política de etiquetas debe contemplar esas variantes. Un ETag tampoco es una credencial, una autorización ni un mecanismo que coordine sistemas que no participan en el mismo control de versiones.

Este ejemplo acepta un `If-Match` con una única etiqueta exactamente como la devuelve su GET. No implementa listas de etiquetas, `*`, el resto de precondiciones HTTP, persistencia, límites de petición o autenticación. Además, permite omitir la condición para mostrar la actualización perdida; una API que requiera protección debe imponer su propia política también a clientes que no la envíen. No expongas este servidor como servicio de producción.

## Ejecutar y comprobar el experimento

Descarga el ZIP anterior y ejecuta desde la raíz de la extracción con Node.js 22 o posterior:

```bash
node --test examples/http-if-match/experiment.test.mjs
node examples/http-if-match/run.mjs
```

Las dos pruebas comprueban `200, 200` y el estado sobrescrito sin condición; después `200, 412, 200`, el estado tras el conflicto y el resultado de combinar los cambios. El programa imprime las mismas dos trazas en JSON. La prueba cubre esta secuencia controlada, no todas las carreras posibles ni el comportamiento de una base de datos.

Para ampliar el caso, cambia ambos clientes para editar `amountMinor` y define cómo debería resolverse el conflicto antes de volver a enviar. Compáralo con [la semántica de los métodos HTTP](/posts/recursos-http-metodos-idempotencia) y con [ETag para revalidar lecturas](/posts/http-semantica-versiones-etag-cache): `If-None-Match` en una lectura y `If-Match` en esta escritura utilizan condiciones con fines distintos.

Referencia: [RFC 9110, semántica HTTP](https://www.rfc-editor.org/rfc/rfc9110.html), consultada el 23 de diciembre de 2026.
