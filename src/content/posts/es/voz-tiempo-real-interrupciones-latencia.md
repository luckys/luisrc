---
id: "P153-REALTIME"
title: "Aplicaciones de voz en tiempo real: latencia, streaming e interrupciones"
published: "2026-11-29T18:00:00Z"
locale: "es"
translationKey: "realtime-voice-interruption-latency"
slug: "voz-tiempo-real-interrupciones-latencia"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P073", "P075", "P150-ASR", "P152-TTS"]
description: "Simula la interrupción de una respuesta de voz y entiende qué estados y tiempos necesita coordinar una aplicación real."
author: "Luis Ramírez Calle"
series: "Audio, vídeo e IA multimodal"
tags: ["audio", "tiempo-real", "streaming", "interrupciones"]
---

Una persona empieza a hablar mientras un asistente todavía está respondiendo. Si la aplicación continúa reproduciendo el audio anterior y, además, procesa la nueva frase, ambos turnos se pisan. Una interfaz de voz necesita decidir cuándo escuchar, cuándo responder y qué hacer con el trabajo que ya está en curso.

Vamos a estudiar ese flujo con una demostración local que permite interrumpir una respuesta. La espera previa está simulada y el audio ya existe: **no hay micrófono, reconocimiento de voz, modelo de lenguaje ni síntesis en streaming**. La utilidad del ejemplo es observar estados y cancelaciones sin confundirlos con un sistema completo.

## Dos formas de construir el recorrido

Una arquitectura por etapas puede conectar **speech-to-text** (**STT**), un modelo que genera una respuesta y **text-to-speech** (**TTS**):

```text
micrófono → VAD / STT → texto → modelo → texto → TTS → altavoz
                  ↑                                      │
                  └──────── interrupción / cancelación ──┘
```

Otra opción es un sistema **speech-to-speech** que procese o genere audio de forma más integrada. Las capacidades y la latencia dependen del modelo y de su implementación; el nombre de la arquitectura por sí solo no determina la calidad, la privacidad ni el tiempo de respuesta.

En una cadena por etapas resulta útil inspeccionar la transcripción y la respuesta textual, pero cada frontera añade decisiones de formato, sincronización y tratamiento de errores. En ambos enfoques necesitamos gestionar estados cuando llega una interrupción.

## Qué es barge-in

**Barge-in** describe la interrupción de una salida de voz cuando la persona empieza a hablar. Un detector de actividad de voz puede aportar una señal de inicio, pero una VAD no distingue perfectamente voz de ruido. Si reacciona demasiado pronto puede cortar una respuesta por un sonido accidental; si espera demasiado, la persona hablará durante más tiempo sobre el audio saliente.

El eco complica la decisión: el micrófono puede captar el propio altavoz y confundir la respuesta del sistema con una nueva intervención. La cancelación de eco, los auriculares, la configuración del dispositivo y el diseño de VAD influyen en el resultado. La demostración siguiente sustituye esa decisión por un botón para estudiar la coordinación sin afirmar que detecta voz.

## Prueba la interrupción

Pulsa **Iniciar respuesta**. El ejemplo espera 1,2 segundos para simular preparación y luego reproduce un WAV local de la [entrega sobre TTS](/posts/sintesis-voz-tts-prosodia-evaluacion). Puedes pulsar **Simular interrupción** durante la espera o mientras suena. También puedes iniciar un nuevo turno para cancelar el anterior.

<iframe src="/assets/interactive/realtime-voice/index.html" title="Simulación de interrupción de una respuesta de voz" loading="lazy" style="width:100%;height:760px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir la demostración en una pestaña](/assets/interactive/realtime-voice/index.html).

Cada evento muestra un número de turno y el tiempo transcurrido desde su inicio según `performance.now()` del navegador. El ejemplo no solicita permisos de micrófono ni envía datos a un servicio. Los números cambian entre ejecuciones y describen únicamente esta simulación en el navegador.

## Qué debe cancelarse

El estado mínimo de un turno puede incluir una solicitud en curso, audio pendiente y una reproducción activa. En el ejemplo, cada turno tiene su propio `AbortController` y su propio elemento de audio. Al interrumpir:

1. Se marca el turno como interrumpido y deja de ser el turno activo.
2. Se cancela la espera artificial mediante `abort()`.
3. Se solicita la pausa del audio de ese turno y se devuelve su posición al inicio cuando está disponible.
4. Una respuesta tardía comprueba si sigue perteneciendo al turno activo antes de iniciar o continuar la reproducción.

La separación de elementos de audio evita que una operación tardía del turno anterior pause accidentalmente el audio del siguiente. El núcleo de la comprobación se parece a esto:

```javascript
await wait(1200, turn.controller.signal);
if (active !== turn || turn.controller.signal.aborted) return;
await turn.audio.play();
if (active !== turn || turn.controller.signal.aborted) {
  turn.audio.pause();
  return;
}
```

En una aplicación real habría que cancelar también las solicitudes y flujos que lo admitan, descartar fragmentos recibidos después de la interrupción y asociar cada mensaje al turno correcto. `AbortController` comunica una cancelación a operaciones que usan su señal, pero no garantiza por sí mismo que un servidor remoto detenga todo el trabajo. Pausar una reproducción local tampoco borra automáticamente la cola de un reproductor o proveedor diferente.

## Medir latencia sin sacar conclusiones de más

Un presupuesto de latencia puede separar captura, detección de final de turno, red, reconocimiento, generación de respuesta, síntesis y reproducción. En una implementación con streaming algunas etapas se solapan, así que no siempre basta con sumar sus duraciones como si fueran estrictamente secuenciales.

Es útil distinguir, por ejemplo, el tiempo hasta recibir el primer fragmento de audio, el tiempo hasta que se solicita o comienza su reproducción y el tiempo total de respuesta. También hay que medir la interrupción: desde la detección o acción del usuario hasta que la salida deja de ser audible. Las métricas deben indicar sus puntos de inicio y fin, el dispositivo, la red y si son tiempos de cliente o de servidor.

En esta demo, `respuesta preparada` ocurre después de una espera programada de 1,2 s. `play resuelto` registra que se ha resuelto la promesa de `play()`; `pausa solicitada` registra la llamada a `pause()`. Ninguno de esos eventos mide directamente cuándo el sonido llegó al oído o dejó de sonar físicamente. Tampoco hemos medido latencia de ASR, modelo ni TTS.

El **jitter** es la variación en el tiempo de llegada de fragmentos. Un buffer puede absorber parte de esa variación, pero añade espera y complica cuánto audio queda pendiente al interrumpir. Este ejemplo reproduce un archivo completo y no implementa un buffer de streaming; sirve para identificar la coordinación que habría que ampliar.

## Comprobar carreras entre turnos

La [prueba del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/realtime-voice-demo) ejecuta tres flujos en un navegador: interrumpir antes de reproducir, interrumpir durante la reproducción y completar un turno posterior. Comprueba que el primer turno no llegue a registrar `play resuelto`, que el segundo solicite pausa y que el tercero termine.

```bash
node packages/realtime-voice-demo/browser-test.mjs
```

Se necesita Chromium compatible con Playwright; `CHROMIUM_PATH` permite indicar un ejecutable existente. Esta prueba observa los eventos y estados de la página en un navegador sin interfaz. No mide el sonido físico, el comportamiento en todos los dispositivos ni una cancelación real de servidor.

### Una carrera que conviene provocar a voluntad

También puede llegar una respuesta asíncrona después de que su turno ya haya sido cancelado. Para comprobar esa secuencia sin depender del momento exacto del navegador, el laboratorio ejecuta el mismo `demo.mjs` con relojes y elementos de audio simulados:

```text
turno 1: iniciar → solicitar play ──→ interrumpir ─────────→ play se resuelve tarde
turno 2:                              iniciar → play resuelto → sigue reproduciendo
```

La prueba controla cuándo se resuelve cada promesa. Verifica que el turno 1 no registre `play resuelto`, que la resolución tardía no pause el audio del turno 2 y que el estado de la interfaz siga siendo `Reproduciendo`. La ejecución deja constancia de dos solicitudes de pausa al elemento antiguo: una al interrumpir y otra al comprobar que la operación ya estaba obsoleta. Cada turno conserva su propio elemento para que esa segunda pausa no afecte al nuevo.

```bash
node --test packages/realtime-voice-demo/turn-race.test.mjs
```

Esta prueba fuerza una ordenación posible de resultados asíncronos mediante sustitutos: no demuestra cómo se comportará `play()` en todos los navegadores ni si un servidor deja de consumir recursos. El identificador de turno protege el estado local incluso cuando una operación finaliza tarde; una integración real debe aplicar la misma regla a sus fragmentos y gestionar la cancelación en cada frontera. En particular, recibir una confirmación local de interrupción no equivale a haber detenido la generación remota.

## Para seguir aprendiendo

- [MDN: AbortSignal](https://developer.mozilla.org/en-US/docs/Web/API/AbortSignal), sobre cancelación de operaciones que aceptan una señal.
- [MDN: pausa de HTMLMediaElement](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/pause), para distinguir la solicitud local de pausa del estado de una cadena remota.
- [Código y prueba de la demostración](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/realtime-voice-demo).
