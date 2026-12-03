---
id: P075-PERMISO
title: 'WebRTC: qué hacer si el micrófono llega después de colgar'
published: 2026-10-17T05:08:30Z
locale: es
translationKey: webrtc-late-microphone-permission
slug: webrtc-cancelar-permiso-microfono-captura-tardia
draft: true
status: draft
level: intermedio
prerequisites: [P075]
description: 'Gestiona la carrera entre cancelar una llamada y recibir una captura de audio, y comprueba que un intento antiguo no interfiera con el siguiente.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, webrtc, audio, concurrencia]
---

Pulsas «Iniciar audio», aparece la solicitud de permiso y decides colgar antes de responder. Después aceptas el permiso. Si la aplicación trata esa respuesta tardía como una llamada vigente, puede dejar una captura abierta o actualizar una pantalla que ya estaba cerrada.

En la [introducción a WebRTC](/posts/webrtc-audio-ice-stun-turn) vimos negociación y cierre. Ahora nos centraremos en esta carrera y en qué debe hacer cada intento con los recursos que recibe.

## Una solicitud de permiso puede quedar pendiente

`getUserMedia({ audio: true })` devuelve una promesa que puede resolverse con un `MediaStream` o rechazarse, por ejemplo si se deniega el permiso. También puede permanecer pendiente si la persona no responde al diálogo, como explica [MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

El botón Colgar puede cancelar **la intención de la aplicación**, pero no debemos asumir que eso cierre el diálogo del navegador o que la promesa deje de resolverse. Si más tarde recibimos un stream, tenemos que reconocer que ya no lo necesitamos y detener sus tracks.

<img src="/assets/visuals/webrtc-late-permission/secuencia.svg" alt="Se solicita captura, la persona cuelga y después llega un stream. La aplicación comprueba que el intento está cancelado y detiene sus tracks." width="900" height="500" loading="lazy" style="width:100%;height:auto" />

## Cancelar el intento y limpiar lo que ya existe

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/realtime-frontend/src/media.ts) asigna un `AbortController` a cada intento de llamada. Al colgar, aborta ese intento, cierra las conexiones creadas y detiene los tracks disponibles.

Archivo: `packages/realtime-frontend/src/media.ts`, extracto de la limpieza:

```typescript
const stop = () => {
  signal.removeEventListener('abort', stop)
  sender.close()
  receiver.close()
  stream?.getTracks().forEach((track) => track.stop())
}
```

En ese momento `stream` puede no existir todavía. Por eso también hay que comprobar la señal **después** de esperar la captura:

```typescript
stream = await navigator.mediaDevices.getUserMedia({ audio: true })
if (signal.aborted) {
  stop()
  throw new DOMException('Cancelado', 'AbortError')
}
```

Aquí `AbortSignal` es una señal que usa nuestro código; no estamos pasándola como argumento a `getUserMedia`. La comprobación posterior evita continuar la negociación con un stream que llegó demasiado tarde. El archivo completo también limpia recursos cuando falla la negociación.

Llamar a `stop()` cambia el `readyState` del track a `ended`. No debemos esperar necesariamente un evento `ended` para saber que nuestra propia llamada a `stop()` terminó el track: [MDN indica que ese evento no se dispara por esa llamada](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop). Si otras capturas comparten la misma fuente física, detener este track tampoco demuestra que todo uso del dispositivo haya terminado.

## Un intento antiguo no debe cerrar el nuevo

Considera esta secuencia:

1. El primer intento solicita audio y queda pendiente.
2. La persona cuelga e inicia un segundo intento.
3. El segundo obtiene audio y establece su conexión local.
4. La captura del primer intento termina tarde.

La señal del primer intento sigue marcada como cancelada. Su resultado debe detenerse sin cambiar el estado del segundo. En el componente, cada callback consulta la señal de **su propio intento** antes de actualizar la interfaz o asignar el stream de audio.

Esta separación importa también en errores y resultados tardíos de negociación. Una variable global como `cancelado = false` reiniciada al iniciar otra llamada puede hacer que una respuesta antigua parezca vigente. La identidad o señal debe pertenecer a la operación que la creó.

## Cómo comprobamos la carrera

La nueva prueba de navegador del [laboratorio de frontend](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/realtime-frontend/tests/browser/app.spec.ts) usa audio sintético de Chromium. Intercepta `getUserMedia`, obtiene un primer stream y **retiene la resolución de la promesa**. Después cuelga, inicia otro intento y espera a que se cree la segunda conexión. Finalmente libera la primera promesa y comprueba que:

- Los tracks del primer stream quedan en `ended`.
- Los tracks del segundo siguen en `live` y la interfaz conserva la conexión nueva.
- Al colgar la segunda llamada, sus tracks también terminan.

Esta técnica controla el orden de la carrera. No abre ni prueba un diálogo real de permisos: la captura es sintética y la demora la introduce el test. Otras pruebas cubren rechazo simulado y transporte local de audio sintético.

Con Node.js 24 o superior y pnpm 12, desde `packages/realtime-frontend` en el repositorio de ejemplos:

```bash
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile --config.strict-dep-builds=false
pnpm --ignore-workspace exec playwright install chromium --only-shell
pnpm --ignore-workspace exec playwright test --grep WebRTC
```

Las cuatro pruebas WebRTC pasaron en Linux con Playwright 1.56.1 y Chromium Headless Shell 141. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/realtime-frontend/README.md) documenta cómo usar un navegador instalado mediante `LAB_CHROMIUM`. No se han probado aquí otros navegadores, dispositivos físicos, TURN ni una llamada entre equipos.

## Ejercicio: rechazar el primer intento después del segundo

Adapta la prueba para que la primera promesa se **rechace** después de que la segunda llamada esté activa. El estado de la interfaz debe seguir correspondiendo a la segunda llamada. Después cuélgala y comprueba que sus tracks terminan. La prueba debe controlar explícitamente cuándo se rechaza la primera promesa, sin depender de un retraso arbitrario.

La siguiente entrega amplía la conexión a [dos pestañas y una medida de ida y vuelta](/posts/webrtc-dos-pestanas-audio-rtt). Esa medida no equivale a latencia de audio de boca a oído.

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [MDN: `getUserMedia`](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).
- [MDN: `MediaStreamTrack.stop`](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop).
- [W3C: WebRTC](https://www.w3.org/TR/webrtc/).
