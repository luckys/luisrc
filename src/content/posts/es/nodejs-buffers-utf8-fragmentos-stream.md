---
id: P015-BUFFERS
title: 'UTF-8 incompleto en un stream: rechazar el error no deshace lo ya procesado'
published: 2026-12-06T13:02:00Z
locale: es
translationKey: nodejs-buffers-utf8-stream-chunks
slug: nodejs-buffers-utf8-fragmentos-stream
draft: true
status: draft
level: intermedio
prerequisites: [P015-PROMISES]
description: 'Compara sustitución y rechazo de UTF-8 malformado y observa qué pasa cuando el error se detecta después de entregar un prefijo.'
author: 'Luis Ramírez Calle'
series: 'Asincronía en Node.js'
tags: [nodejs, javascript, streams, unicode]
---

Un consumidor empieza a procesar un archivo y recibe un prefijo válido. Al terminar el flujo, el decodificador descubre que faltan bytes para completar el último carácter. Rechazar la entrada puede ser la decisión correcta, pero no revierte automáticamente lo que el consumidor ya hizo con ese prefijo.

La lección `05.stream-log-pipeline/01.cycle-1-transform-and-backpressure` del curso de Node ya explica cómo `StringDecoder` reconstruye caracteres repartidos entre fragmentos. Aquí investigamos una decisión diferente: **qué hacer ante bytes UTF-8 inválidos o incompletos al terminar**, y cómo afecta el momento de detección a los efectos del procesamiento.

## Los mismos fragmentos, políticas distintas

El [laboratorio](https://github.com/luckys/luisrc-blog/tree/main/examples/node-utf8-finalizacion) conecta una fuente, un `Transform` con `TextDecoder` y un destino en memoria. Comparamos el modo predeterminado, que sustituye secuencias inválidas, con `fatal: true`, que rechaza errores de decodificación.

```text
bytes → TextDecoder en Transform → destino recibe prefijos
                   │                        │
                   └── final: decode() ── error posible
                                            │
                              pipeline se rechaza; lo entregado sigue ahí
```

Con Node.js 22.22.0 obtuvimos los siguientes resultados. `�` representa U+FFFD, el carácter de sustitución:

| Bytes por fragmento (hexadecimal) | Sustitución: texto / error | `fatal`: texto / error |
| --- | --- | --- |
| `41` · `e2 82` · `ac` | `A€` / ninguno | `A€` / ninguno |
| `41` · `e2 82` · fin | `A�` / ninguno | `A` / `TypeError` |
| `41` · `ff` · `42` | `A�B` / ninguno | `A` / `TypeError` |

<iframe src="/assets/interactive/node-utf8-finalizacion/explorer.html" title="Comparación de sustitución y rechazo de UTF-8 inválido" loading="lazy" width="100%" height="420" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/node-utf8-finalizacion/explorer.html). Muestra resultados archivados de las pruebas, sin procesar archivos del usuario.

## Por qué el error puede aparecer al final

UTF-8 codifica `€` como `e2 82 ac`. Después de recibir solo `e2 82`, el decodificador aún no sabe si falta el último byte porque llegará en otro fragmento. Con `{ stream: true }` conserva ese estado. Si llega `ac`, produce el carácter; si el flujo termina, una llamada final a `decode()` sin `stream: true` hace que procese el estado pendiente.

Archivo: `examples/node-utf8-finalizacion/experiment.mjs`, funciones del `Transform`.

```js
transform(chunk, encoding, callback) {
  try { callback(null, decoder.decode(chunk, { stream: true })); }
  catch (error) { callback(error); }
},
flush(callback) {
  try { callback(null, decoder.decode()); }
  catch (error) { callback(error); }
},
```

El decodificador se crea una vez por flujo con `new TextDecoder('utf-8', { fatal: ... })`. La llamada final es necesaria incluso si el último `decode` con `stream: true` no produjo texto: sin ella, una secuencia pendiente podría quedar sin validar ni emitirse. El [estándar Encoding](https://encoding.spec.whatwg.org/#interface-textdecoder) especifica las opciones de streaming y el tratamiento de errores.

En el caso `ff`, el byte ya es inválido cuando llega; el modo estricto falla durante la transformación, sin esperar al final. No todos los errores se detectan en `_flush`.

## Un error de decodificación no es un rollback

En nuestro destino, `A` ya se acumuló antes de que el decodificador rechazara la secuencia siguiente. `pipeline` propaga el error y gestiona el cierre de las etapas, pero no puede deshacer una escritura externa ya realizada por un consumidor. Nuestro experimento muestra una variable en memoria, no ejecuta una transacción de base de datos ni demuestra el comportamiento de un sistema remoto.

Si el requisito es aceptar el archivo completo o no aplicar ningún cambio, separa recepción y confirmación: por ejemplo, almacena temporalmente y valida antes de publicar, o usa una transacción cuando **todos** los efectos necesarios estén cubiertos por ella. Una transacción de base de datos no revierte por sí sola un correo o una llamada a otro servicio. También hacen falta límites de tamaño, limpieza y tratamiento de fallos en el almacenamiento temporal.

Si el producto acepta texto con sustituciones —por ejemplo, para mostrar un log dañado— el modo por defecto puede mantener datos legibles. Si necesita preservar bytes originales para diagnóstico o procesamiento posterior, guarda esos bytes por separado: una vez sustituidos, el texto no identifica de forma inequívoca la entrada original. UTF-8 válido tampoco demuestra que un archivo esté completo: un corte entre caracteres puede dejar una secuencia válida pero un documento incompleto; para detectarlo hace falta una garantía adicional del protocolo o del formato.

## Reproducir

Con Node.js 22, desde la raíz del blog:

```bash
node examples/node-utf8-finalizacion/run.mjs
node --test examples/node-utf8-finalizacion/experiment.test.mjs
```

Las pruebas comprueban tres entradas y ambas políticas. El destino acumula una cadena pequeña en memoria; no medimos rendimiento ni memoria de archivos grandes. Tampoco probamos cancelación, errores de red o recuperación de efectos externos. Para estudiar cómo controlar la acumulación en el destino, sigue con [backpressure y `highWaterMark`](/posts/nodejs-streams-backpressure-pipeline).

**Ejercicio:** añade la entrada `41 · e2 82 ac · 42` y comprueba que ambas políticas entregan `A€B`. Después termina el flujo tras `41` y verifica que la decodificación tiene éxito aunque el texto esperado originalmente fuera más largo: la validez UTF-8 no prueba integridad del documento.

## Referencias

Consultadas el 21 de diciembre de 2026: [WHATWG Encoding: `TextDecoder`](https://encoding.spec.whatwg.org/#interface-textdecoder) y [Node.js: `pipeline`](https://nodejs.org/docs/latest-v22.x/api/stream.html#streampipelinestreams-options).
