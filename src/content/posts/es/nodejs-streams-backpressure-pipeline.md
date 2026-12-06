---
id: P015-STREAMS
title: 'Streams y backpressure en Node.js: qué hacer cuando el consumidor va más lento'
published: 2026-12-06T13:03:00Z
locale: es
translationKey: nodejs-streams-backpressure-pipeline
slug: nodejs-streams-backpressure-pipeline
draft: true
status: draft
level: intermedio
prerequisites: [P015-BUFFERS]
description: 'Observa backpressure entre streams, entiende highWaterMark y usa pipeline para propagar errores en un ejemplo local.'
author: 'Luis Ramírez Calle'
series: 'Asincronía en Node.js'
tags: [nodejs, javascript, streams, rendimiento]
---

Una fuente produce datos más rápido de lo que el destino puede escribirlos. Si seguimos acumulando fragmentos sin atender a esa diferencia de velocidad, el uso de memoria puede crecer aunque cada operación sea asíncrona.

**Backpressure** es la señal que permite al flujo frenar temporalmente la producción cuando el consumidor necesita ponerse al día. No es un límite mágico de memoria: cada etapa y su forma de almacenar datos siguen importando.

## Tres etapas con velocidades distintas

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/node-streams-lab) conecta una fuente, un transformador de UTF-8 y un destino que retrasa cada escritura:

```text
Readable: bytes ──> Transform: decodificar ──> Writable lento
       ↑                                               │
       └────────────── backpressure ───────────────────┘
```

La fuente divide un texto en buffers pequeños. El transformador utiliza `StringDecoder`, explicado en [la entrega anterior](/posts/nodejs-buffers-utf8-fragmentos-stream). El destino usa `setImmediate` para completar cada escritura más tarde, simulando un consumidor que no termina inmediatamente.

```js
const sink = new SlowSink(failAfter);
await pipeline(Readable.from(chunks()), new Utf8Decoder(), sink);
return {
  text: Buffer.concat(sink.parts).toString('utf8'),
  backpressureSignals: sink.backpressureSignals,
};
```

El fragmento procede del ejemplo completo, que importa `pipeline` desde `node:stream/promises`. El destino cuenta las llamadas a `write` que devuelven `false`; la prueba comprueba que al menos una ocurre y que el texto final es correcto.

## Qué significa write() === false

Un `Writable` dispone de un umbral llamado `highWaterMark`. Cuando la cantidad encolada alcanza o supera ese umbral, `write()` devuelve `false`: quien escribe manualmente debería dejar de enviar más datos hasta recibir `drain`, y también debe tratar errores y cierre del stream.

En streams de bytes el umbral se expresa normalmente en bytes; en *object mode*, en objetos. Es un umbral de señalización, no un límite estricto: un fragmento puede superarlo y otras etapas también tienen sus propios buffers. La [documentación de streams de Node.js](https://nodejs.org/api/stream.html) explica sus unidades y el evento `drain`.

En el laboratorio el destino configura `highWaterMark: 1` para provocar la señal con una entrada pequeña. No es una recomendación de configuración. Elegir un valor implica considerar el tamaño de los fragmentos, el destino, la latencia y la memoria disponible.

## Pipeline conecta el flujo y propaga fallos

`pipeline` coordina las etapas y devuelve una promesa que se rechaza si una falla. La prueba simula un error en el destino y comprueba ese rechazo. Esto facilita tratar el fallo en el código que invoca la tubería, aunque la aplicación sigue necesitando decidir qué registrar, qué respuesta devolver y cómo limpiar sus propios recursos.

El ejemplo no demuestra memoria acotada: empieza con el texto completo en un buffer y el destino guarda todo el resultado para compararlo. En un flujo real, también importa evitar acumulaciones propias, controlar la entrada y considerar cancelación, límites y errores de cada recurso.

## Ejecutar las pruebas

Con Node.js 20 o posterior, desde el repositorio de ejemplos:

```bash
cd packages/node-streams-lab
node --test streams.test.mjs
```

Las tres pruebas comprueban reconstrucción de texto, presencia de una señal de backpressure, propagación del error y rechazo de un tamaño de fragmento inválido. Como ejercicio, cambia el tamaño de los fragmentos y el `highWaterMark`; observa las señales, pero no interpretes su número como una medida directa de memoria o rendimiento.
