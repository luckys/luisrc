---
id: "GEN-STREAMING"
title: "Streaming de tokens: medir TTFT y separar emisión de llegada"
published: "2026-10-29T13:00:00Z"
locale: "es"
translationKey: "text-generation-gen-streaming"
slug: "generacion-streaming-ttft-latencia"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["GEN-CONTEXT"]
description: "Cómo medir streaming real sin confundir frames, chunks y relojes. Código probado, trazas reales y visualizaciones."
author: "Luis Ramírez Calle"
series: "Generación de texto: decisiones, contexto y streaming"
tags: ["nlp", "text-generation", "sampling", "streaming"]
---

El productor terminó una respuesta en unos 1,296 ms, pero el consumidor registró el final a los 3,338 ms. En otra petición, dos tokens llegaron juntos en un mismo chunk. Emitir un token y recibirlo son eventos distintos, incluso cuando ambos procesos corren en la misma máquina.

**Streaming** permite entregar partes de una respuesta antes del final. Para medirlo necesitamos definir dónde empieza la petición, qué cuenta como primer token y qué reloj observa cada evento.

## El experimento produce tokens antes de enviarlos

El proceso Python carga el modelo, emite `ready` y espera una petición por stdin. El cliente Node la envía después de recibir esa señal. A partir de ahí, Python ejecuta cada paso de generación y escribe un frame **JSONL** con `flush`.

No precomputamos una frase para mostrarla con pausas ni introducimos sleeps. Cada evento de token sale después de su forward y su selección. El siguiente paso continúa desde el prefijo ampliado.

El modelo es el mismo Transformer causal pequeño del bloque anterior, sin KV cache. La comunicación es un pipe local gestionado mediante Docker. No estamos midiendo una API HTTP, una conexión remota ni un modelo de miles de millones de parámetros.

<img src="/assets/visuals/text-generation/GEN-STREAMING.svg" alt="Cómo medir streaming real sin confundir frames, chunks y relojes. El recorrido sigue las entradas, las operaciones y la evidencia conservada para interpretar la generación." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

## Un frame no equivale a un chunk de transporte

Cada línea JSONL es un mensaje lógico. Un evento de lectura del consumidor puede contener parte de una línea o varias líneas juntas. El cliente acumula datos y solo parsea cuando encuentra el separador de línea.

En la petición R4, los dos primeros tokens comparten chunk de llegada. Se habían producido en pasos separados, pero el consumidor los observó en el mismo callback. La [documentación de streams de Node](https://nodejs.org/api/stream.html) ayuda a distinguir la lectura de chunks de los mensajes que define nuestra aplicación.

`flush` evita que el productor retenga voluntariamente esos datos en su buffer de salida. No obliga al sistema operativo, a otro buffer o al lector a entregar un callback distinto por token.

Por eso guardar solo un tiempo por chunk y llamarlo «tiempo de cada token» puede ocultar cómo se agrupó la entrega. Conservamos tanto el índice del frame como el ID del chunk que lo contenía.

## TTFT, intervalo y finalización responden preguntas distintas

**Time to first token**, o **TTFT**, mide desde que el cliente envía la petición hasta que recibe la primera línea de token. El tiempo total termina al recibir `done`.

El intervalo medio observado entre tokens se calcula como `(llegada del último − llegada del primero) / (n − 1)`, cuando hay al menos dos. No dividimos entre n porque entre cinco tokens hay cuatro intervalos.

Esta función se ejecuta al resumir las trazas del cliente y del productor:

```javascript
export function summarize(arrivals, doneMs) {
  if (
    !arrivals.length ||
    !Number.isFinite(doneMs) ||
    arrivals.some((t, i) =>
      !Number.isFinite(t) || t < 0 || (i > 0 && t < arrivals[i - 1])
    ) ||
    doneMs < arrivals.at(-1)
  ) throw Error('Invalid monotonic timing');

  return {
    tokens: arrivals.length,
    ttftMs: arrivals[0],
    totalMs: doneMs,
    meanInterTokenMs: arrivals.length > 1
      ? (arrivals.at(-1) - arrivals[0]) / (arrivals.length - 1)
      : null
  };
}
```

Para una sola emisión, el intervalo medio no está definido y devolvemos null. Si varios tokens llegan en el mismo chunk, algunos intervalos pueden ser cero. Eso no significa que el modelo haya calculado varios tokens sin coste.

Contamos EOS como token emitido. En estas peticiones hay cinco eventos de token, incluido ese final, más `done`. Otra API podría contar de otra forma; comparar cifras exige igualar el contrato.

## Cada proceso mide diferencias dentro de su propio reloj

Python utiliza `perf_counter_ns`; Node, `hrtime.bigint`. Guardamos duraciones relativas. No restamos un timestamp absoluto de Python a otro de Node para inventar un tiempo de tránsito.

La [documentación de Python sobre performance counters](https://docs.python.org/3/library/time.html#time.perf_counter_ns) explica su uso para duraciones. En nuestro registro, el elapsed del productor incluye cálculo y emisiones anteriores; no es exclusivamente tiempo de kernels.

También guardamos `inferenceStepMs`: abarca el trabajo del iterador para producir el evento, incluidos forward, tratamiento de probabilidades y código Python. No lo presentamos como una medida aislada del hardware de atención.

El TTFT del cliente incluye comunicación y scheduling de la petición y de la respuesta. La carga del modelo y el arranque del contenedor ocurren antes de `ready` y quedan fuera de ese TTFT.

## Las muestras muestran variación que una mediana no explica sola

Ejecutamos dos warmups y cinco peticiones medidas. Las medianas del cliente son **1,125774 ms** de TTFT, **1,946817 ms** de total y **0,1745685 ms** de intervalo medio. Son observaciones de este experimento local.

<img src="/assets/interactive/text-generation/latency.svg" alt="TTFT y tiempo total observados por el cliente en cinco peticiones por pipe local. Los valores varían entre muestras y excluyen los dos warmups y el arranque del modelo." width="360" height="400" loading="lazy" style="width:100%;height:auto" />

R3 tarda aproximadamente 3,338 ms desde el punto de vista del consumidor, mientras el elapsed final del productor ronda 1,296 ms. En R4 la coalescencia hace que los primeros tokens lleguen juntos. Esos casos muestran por qué conviene conservar eventos y no solo una cifra agregada.

No calculamos un p95 representativo con cinco muestras ni deducimos capacidad de servicio. Faltarían carga, concurrencia, distribución de longitudes y otras condiciones si quisiéramos evaluar un sistema de producción.

## Streaming cambia cuándo se entrega, no elimina el trabajo

Entregar pronto puede mejorar la percepción de espera, pero no demuestra que el modelo necesite menos cómputo. Un sistema puede tener TTFT bajo y continuación lenta, o tardar más en empezar y completar después con rapidez.

Nuestro laboratorio no compara dos servicios equivalentes con y sin streaming ni mide una mejora de experiencia de usuario. Comprueba el mecanismo y conserva la llegada real de frames para explicar sus métricas.

## Garantías y límites

La captura es streaming real por pipe, con dos procesos y relojes relativos. No es un benchmark de LLM, GPU o red. El visor hace replay manual de eventos; no reproduce su velocidad ni ejecuta inferencia en vivo.

<iframe src="/assets/interactive/text-generation/explorer.html" title="Replay de decisiones por token, filtros sobre logits guardados y frames de streaming medidos" width="100%" height="900" loading="lazy"></iframe>

## Ejercicio: compara producción y llegada sin mezclar relojes

Selecciona R4 en Llegada de tokens y observa qué frames comparten chunk. Después revisa R3 y compara los resúmenes relativos de productor y cliente. No calcules tránsito restando sus timestamps absolutos.

Continúa con [seeds y determinismo](/posts/generacion-seeds-determinismo-reproducibilidad) para separar qué puede reproducir el verificador y qué permanece como observación temporal.

## Código completo y pruebas

El [laboratorio text-generation](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/text-generation) contiene el [protocolo previo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/protocol.json), la [generación Python](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/generation.py), los [helpers contrastados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/sampling.mjs) y las capturas de [36 recorridos](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/results/observations.json) y [streaming real](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/text-generation/results/streaming.json).

Con Node 24.19 o posterior, pnpm y Docker:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm install --frozen-lockfile
pnpm --filter @luisrc-examples/text-generation runtime:fetch
pnpm --filter @luisrc-examples/text-generation test
pnpm --filter @luisrc-examples/text-generation test:container
pnpm --filter @luisrc-examples/text-generation verify
```

`verify` recalcula generaciones y audita las métricas temporales archivadas. No exige que otra medición de tiempo sea idéntica ni reemplaza las capturas.

## Referencias

- [Node.js: streams y buffering](https://nodejs.org/api/stream.html).
- [Python: performance counter](https://docs.python.org/3/library/time.html#time.perf_counter_ns).
