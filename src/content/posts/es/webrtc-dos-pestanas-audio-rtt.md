---
id: FRONTEND-WEBRTC-TWO-TABS
title: 'WebRTC entre dos pestañas: audio sintético y una medida de ida y vuelta'
published: 2026-10-17T05:08:30Z
locale: es
translationKey: frontend-webrtc-two-tabs-audio-rtt
slug: webrtc-dos-pestanas-audio-rtt
draft: true
status: draft
level: avanzado
prerequisites: [P075]
description: 'Negocia dos conexiones WebRTC en pestañas distintas, comprueba paquetes de audio sintético y mide un RTT de datos sin confundirlo con la latencia de voz.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: ['webrtc', 'audio', 'frontend', 'testing', 'latencia']
---

Una llamada puede mostrar «conectada» y, aun así, dejar preguntas abiertas: ¿están llegando paquetes de audio a ambos extremos?, ¿qué mide realmente el tiempo de ida y vuelta que aparece en una estadística?

En [WebRTC, ICE, STUN y TURN](/posts/webrtc-audio-ice-stun-turn) usamos dos conexiones dentro de una página. Ahora probaremos dos pestañas con conexiones separadas, audio sintético y un `DataChannel` para medir un ping local. La prueba no usa dos equipos ni una red remota.

## Dos conexiones necesitan señalización

Cada pestaña crea su propio `RTCPeerConnection`. Para negociar, una envía una **oferta SDP**, la otra responde y ambas intercambian candidatos ICE. SDP describe parámetros de la sesión; no es el audio.

En este laboratorio usamos **BroadcastChannel** para transportar esos mensajes entre pestañas del mismo origen. Es una solución cómoda para el experimento, pero no conecta navegadores, orígenes ni equipos distintos. Una aplicación real necesitaría una señalización adecuada, autenticada y compatible con su entorno.

<img src="/assets/visuals/realtime-frontend/webrtc-dos-pestanas.svg" alt="Dos pestañas intercambian oferta, respuesta y candidatos mediante BroadcastChannel; después transmiten audio sintético y un ping por DataChannel." width="1000" height="380" loading="lazy" style="width:100%;height:auto" />

Primero preparamos la pestaña receptora. Después, la emisora crea la oferta. Los candidatos pueden llegar antes de que se establezca la descripción remota; el ejemplo los guarda temporalmente y los aplica después. Eso evita depender del orden de llegada de mensajes asíncronos.

## Añade una pista de audio a cada extremo

Cada página solicita una pista y la añade a su conexión:

```js
const media = await navigator.mediaDevices.getUserMedia({
  audio: true,
  video: false,
})
const peer = new RTCPeerConnection({ iceServers: [] })
for (const track of media.getTracks()) peer.addTrack(track, media)

peer.onicecandidate = ({ candidate }) => {
  if (candidate) send('ice', candidate.toJSON())
}
```

La prueba automatizada configura Chromium para usar una **fuente sintética** y concede permiso solo al origen local. No graba archivos ni usa el micrófono físico. `iceServers: []` significa que el ejemplo no configura STUN ni TURN; que funcione en una máquina no demuestra conectividad a través de NAT o firewalls remotos. La especificación describe las APIs de conexión y medios. [W3C WebRTC](https://www.w3.org/TR/webrtc/).

Cuando llega una pista remota, la página la asocia a un elemento `audio`. La prueba consulta `getStats()` en cada peer y espera a que el contador de paquetes RTP entrantes de audio sea mayor que cero. Eso demuestra que se observaron paquetes, no que una persona haya escuchado o evaluado su calidad.

## Mide un ping sin llamarlo latencia de voz

Una pestaña abre un `DataChannel`. Envía `ping`, la otra responde `pong` y la primera mide el intervalo con su propio reloj monotónico:

```js
// Emisor: ambos instantes se miden en la misma página.
pingStart = performance.now()
dataChannel.send('ping')

// Al recibir pong:
const rttMs = performance.now() - pingStart
```

Es una medida de **ida y vuelta de ese mensaje de datos**, incluyendo la planificación de ambas páginas. No mide el recorrido del audio desde la captura hasta la reproducción. Tampoco se puede dividir por dos y afirmar que eso sea la latencia de voz en una dirección.

La prueba también recoge `currentRoundTripTime` de un candidate pair nominado cuando está disponible. Esa estadística se expresa en segundos y tiene una definición distinta a nuestro ping de aplicación; puede no aparecer en todas las ejecuciones. [W3C: estadísticas WebRTC](https://www.w3.org/TR/webrtc-stats/).

## Una ejecución local, no un benchmark

En una ejecución con Chromium Headless Shell 141.0.7390.37 en un solo equipo, se observaron seis paquetes de audio entrantes en cada pestaña antes de tomar la muestra. El ping del `DataChannel` tardó **3,0 ms**. El RTT informado por el candidate pair fue **0,001 s** en cada extremo.

Es una sola observación y los contadores dependen del momento de lectura. No hay una distribución, medición acústica, carga de red ni comparación entre navegadores. Al repetir la prueba las cifras pueden cambiar; una diferencia entre las dos métricas no indica automáticamente un problema, porque miden recorridos y momentos distintos.

## Reproduce el laboratorio

El [código y la prueba](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/webrtc-two-tabs) usan Playwright y un servidor local con puerto efímero:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter webrtc-two-tabs-lab exec playwright install chromium --only-shell
pnpm --filter webrtc-two-tabs-lab exec node --test lab.test.mjs
```

El último comando sobrescribe `results.json`; conserva una copia si necesitas comparar una ejecución anterior. La prueba espera la conexión, comprueba paquetes de audio en ambos sentidos, mide el ping y cierra las dos conexiones. Antes de colgar, verifica que las dos pistas locales están `live` y que cada elemento de audio tiene asociada una pista remota. Después comprueba que las pistas locales quedan en estado `ended`. Guarda solo cifras y versión del navegador en `results.json`, sin SDP, direcciones IP ni audio. Una ejecución adicional de estas aserciones pasó el 27 de diciembre de 2026 con Chromium Headless Shell 151 en una copia temporal; no sustituyó la captura histórica citada arriba. La asociación de una pista no demuestra que se haya reproducido ni escuchado audio.

La instalación automática de Chromium quedó detenida durante la extracción en la máquina de esta ejecución; se utilizó el archivo descargado y verificado en un directorio temporal. El README explica cómo indicar un ejecutable local compatible mediante `LAB_CHROMIUM` si es necesario.

## Lo que falta para una llamada real

Habría que estudiar señalización entre equipos, autorización, STUN y TURN, pérdida de red, reconexión y comportamiento en dispositivos y navegadores distintos. La experiencia de voz exige además medir captura, codificación, jitter buffer y reproducción con un método apropiado; ni el ping ni los paquetes recibidos sustituyen esa prueba.

El laboratorio ayuda a observar una negociación real entre dos páginas locales. Su resultado no es una garantía de calidad ni una configuración lista para exponer a Internet.

## Referencias

- [W3C: WebRTC](https://www.w3.org/TR/webrtc/).
- [W3C: WebRTC Statistics](https://www.w3.org/TR/webrtc-stats/).
- [MDN: Broadcast Channel API](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API).
