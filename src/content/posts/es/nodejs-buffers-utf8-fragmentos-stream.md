---
id: P015-BUFFERS
title: 'Buffers y UTF-8 en Node.js: qué ocurre cuando un carácter llega en varios fragmentos'
published: 2026-12-06T13:02:00Z
locale: es
translationKey: nodejs-buffers-utf8-stream-chunks
slug: nodejs-buffers-utf8-fragmentos-stream
draft: true
status: draft
level: intermedio
prerequisites: [P015-PROMISES]
description: 'Aprende a distinguir bytes de caracteres y reconstruye texto UTF-8 cuando sus bytes llegan repartidos entre fragmentos.'
author: 'Luis Ramírez Calle'
series: 'Asincronía en Node.js'
tags: [nodejs, javascript, streams, unicode]
---

Un archivo llega en fragmentos de bytes. Si convertimos cada fragmento a texto por separado, un carácter UTF-8 cuyos bytes se repartan entre dos fragmentos puede aparecer como caracteres de sustitución. La frontera de un fragmento no tiene por qué coincidir con la frontera de un carácter.

Vamos a dividir un texto a propósito y reconstruirlo con `StringDecoder`. Después conectaremos esa transformación a un stream con un consumidor lento.

## Un buffer contiene bytes, no caracteres completos

Un `Buffer` de Node.js representa una secuencia de bytes. UTF-8 puede usar varios bytes para codificar un carácter; por ejemplo, `€` ocupa tres:

```js
const bytes = Buffer.from('€', 'utf8');
console.log(bytes);        // <Buffer e2 82 ac>
console.log(bytes.length); // 3 bytes
```

Si la entrada se corta tras el primer byte, cada mitad contiene una secuencia UTF-8 incompleta:

```text
carácter:        €
bytes UTF-8:     e2  82 ac
fragmentos:     [e2] [82 ac]
```

Llamar a `toString('utf8')` en cada fragmento de forma independiente no conserva el byte pendiente para la siguiente llamada. Tampoco es seguro asumir que el número de bytes, el número de unidades UTF-16 de una cadena JavaScript y el número de caracteres percibidos por una persona coinciden.

## Un decodificador conserva la secuencia incompleta

```js
import { StringDecoder } from 'node:string_decoder';

const decoder = new StringDecoder('utf8');
const bytes = Buffer.from('€', 'utf8');
console.log(decoder.write(bytes.subarray(0, 1))); // cadena vacía
console.log(decoder.write(bytes.subarray(1)));    // €
console.log(decoder.end());                       // cadena vacía
```

`write` conserva los bytes incompletos hasta recibir los siguientes. `end` finaliza el decodificador y permite tratar cualquier secuencia pendiente. En el [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/node-streams-lab/streams.mjs), un `Transform` llama a `write` por cada fragmento y a `end` en `_flush`.

El decodificador reconstruye secuencias válidas repartidas entre fragmentos; no convierte automáticamente una entrada malformada en una entrada válida. Si una aplicación necesita rechazar UTF-8 inválido en lugar de aceptar sustituciones, debe elegir una estrategia de decodificación y validación apropiada.

## Una prueba con fragmentos pequeños

Con Node.js 20 o posterior, desde el repositorio de ejemplos:

```bash
cd packages/node-streams-lab
node --test streams.test.mjs
```

La prueba parte de `A€🙂Z`, lo codifica y lo divide en fragmentos de dos bytes. Comprueba que el resultado sea el texto original. También verifica backpressure y un fallo del destino, que explicamos en la [siguiente entrega](/posts/nodejs-streams-backpressure-pipeline).

El ejemplo usa un texto pequeño que ya existe en memoria y acumula el resultado para comprobarlo. No demuestra cuánto ocuparía una transferencia de un archivo grande. La [documentación de StringDecoder](https://nodejs.org/api/string_decoder.html) describe cómo conserva bytes incompletos entre llamadas.
