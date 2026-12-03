---
id: P070-WORKERS
title: 'Web Workers: sacar un cálculo del hilo principal sin perder el control'
published: 2026-10-17T05:03:30Z
locale: es
translationKey: web-workers-main-thread
slug: web-workers-calculo-hilo-principal
draft: true
status: draft
level: intermedio
prerequisites: [P070, P069]
description: 'Ejecuta un cálculo en un dedicated worker, intercambia mensajes y decide qué hacer cuando la persona cancela o inicia otra tarea.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, rendimiento, javascript, web-workers]
---

La persona escribe en un buscador mientras la página procesa una colección grande. Si ese cálculo ocupa el hilo principal durante demasiado tiempo, el navegador puede tardar en atender la siguiente pulsación, aunque el campo parezca listo para recibirla.

En el [artículo de rendimiento frontend](/posts/rendimiento-frontend-medir-antes-optimizar) vimos que medir solo una función no describe toda una interacción. Ahora separaremos un cálculo del trabajo de la página y veremos qué responsabilidades aparecen al hacerlo.

## Qué puede hacer un Web Worker

Un **Web Worker** ejecuta JavaScript en un contexto separado del hilo principal de la página. En este ejemplo usaremos un **dedicated worker**, creado por una página y comunicado con ella mediante mensajes. El worker hace el cálculo; la página recibe el resultado y actualiza la interfaz.

El worker no puede manipular directamente el DOM de la página. Tampoco convierte por sí solo un algoritmo ineficiente en uno eficiente: sigue consumiendo recursos y hay trabajo adicional al crear el worker y comunicar datos. La [guía de MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers) explica el modelo de mensajes y sus límites.

<img src="/assets/visuals/frontend-worker/mensajes.svg" alt="La página envía un límite a un worker, que calcula el resultado y lo devuelve. La página actualiza el DOM y puede terminar el worker." width="900" height="470" loading="lazy" style="width:100%;height:auto" />

[Prueba la demo interactiva](/assets/interactive/frontend-worker/index.html). Cuenta primos hasta un límite, cancela o inicia otro cálculo. El campo de notas pertenece a la página y no se envía al worker. La demo enseña el intercambio y el ciclo de vida; no compara tiempos ni mide INP.

## Elegir primero qué trabajo merece moverse

Antes de crear un worker, comprueba dónde se consume el tiempo con el profiler del navegador. Una consulta lenta, miles de nodos DOM o un handler que hace demasiado trabajo necesitan intervenciones distintas.

Si identificas un cálculo puro suficientemente costoso, considera varias opciones: hacerlo menos costoso, procesarlo por partes cediendo el control o moverlo a un worker. Dividir una tarea larga puede permitir que el hilo principal atienda otros eventos entre fragmentos, aunque el trabajo total siga existiendo. [web.dev explica estas estrategias para reducir el input delay](https://web.dev/articles/optimize-input-delay).

El laboratorio cuenta primos por divisiones sucesivas porque el resultado es fácil de verificar, no porque sea el algoritmo más eficiente para esta tarea. Limita la entrada a 200 000 para mantener el ejemplo acotado.

## Enviar trabajo y recibir un resultado

Archivo: `packages/frontend-worker/worker.mjs`:

```javascript
import { countPrimes } from './primes.mjs';

self.onmessage = ({ data }) => {
  try { self.postMessage({ count: countPrimes(data.limit) }); }
  catch { self.postMessage({ error: 'No se pudo completar el cálculo.' }); }
};
```

La página crea un worker de tipo módulo, le envía el límite y escucha su respuesta. En el [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/frontend-worker/app.mjs), el handler también valida la entrada, muestra errores y libera el worker al terminar.

Archivo: `packages/frontend-worker/app.mjs`, extracto del envío:

```javascript
const worker = new Worker(new URL('./worker.mjs', import.meta.url), {
  type: 'module',
});
active = worker;
worker.onmessage = ({ data }) => {
  if (active !== worker) return;
  status.textContent = data.error || `Hay ${data.count} números primos hasta ${value}.`;
  stop();
};
worker.postMessage({ limit: value });
```

La comprobación de identidad impide que un worker que ya no es el activo cambie el mensaje. El ejemplo valida el límite en la interfaz y también en la función de cálculo: no basta con confiar en los atributos del formulario.

## Cancelar y sustituir trabajo

Si la persona pulsa Cancelar, la demo llama a `terminate()` y descarta ese worker. Si inicia otra operación, termina primero la anterior y crea una nueva. Es una elección sencilla para un ejemplo con una tarea por worker; crear uno por cada operación puede resultar caro en una aplicación con tareas pequeñas y frecuentes.

Otra opción es reutilizar el worker e identificar cada petición para ignorar respuestas antiguas. Si también quieres interrumpir un cálculo síncrono que ya está ejecutándose, enviar un mensaje de cancelación no basta por sí solo: el worker necesita volver a atender su cola de mensajes. Podrías dividir el trabajo en fragmentos y comprobar la cancelación entre ellos, o terminar el worker cuando esa semántica sea apropiada.

Terminar el worker detiene ese contexto; no deshace automáticamente una operación externa que ya haya comenzado. Para peticiones o escrituras, el protocolo de cancelación y reconciliación necesita sus propias garantías. El artículo sobre [resultados desconocidos](/posts/fallos-parciales-timeout-resultado-desconocido) aborda ese problema.

## Los mensajes también tienen coste

`postMessage` usa el algoritmo de **structured clone** para muchos tipos de datos. Una función o un nodo DOM no se pueden enviar de esa manera. Con objetos grandes, copiar datos puede consumir tiempo y memoria; conviene incluir ese coste al medir la solución completa. Consulta los [tipos y límites de structured clone](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm).

Algunos objetos, como `ArrayBuffer`, pueden transferirse en lugar de copiarse. Transferir cambia la propiedad del recurso y deja el buffer original inutilizable en el emisor. No usamos transferencia ni memoria compartida en esta demo: enviamos un número y recibimos otro. La [referencia de `postMessage`](https://developer.mozilla.org/en-US/docs/Web/API/Worker/postMessage) detalla las opciones.

## Ejecutar y comprobar el ejemplo

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/frontend-worker) contiene los archivos completos. Con Node.js 24 o superior, desde la raíz:

```bash
node --test packages/frontend-worker/tests/*.test.mjs
```

Pasan tres pruebas del cálculo y tres de navegador en Linux con Playwright 1.56.1 y Chromium Headless Shell 141. Las de navegador comprueban el resultado, una cancelación solicitada en el mismo turno y la sustitución por una segunda tarea. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/frontend-worker/README.md) explica cómo reproducirlas y documenta una incidencia al extraer Chromium.

No se ha medido el tiempo que tarda una tecla en responder durante el cálculo ni el coste de crear el worker. Tampoco se ha probado la demo con otros navegadores o lectores de pantalla. Para evaluar una aplicación real, registra una interacción representativa antes y después, con los mismos datos, dispositivo y condiciones; observa también los costes de preparación y transferencia.

## Ejercicio: probar una entrada límite

Añade pruebas para los límites 25 y 49, que deben devolver nueve y quince respectivamente. Después modifica la prueba de sustitución para iniciar dos cálculos seguidos con límites diferentes: el resultado visible debe corresponder al segundo. Si amplías el ejercicio a un worker reutilizable, documenta cómo identificas cada petición y cómo evitas publicar una respuesta obsoleta.

La siguiente entrega trata [tablas grandes, paginación y selección](/posts/tablas-grandes-paginacion-virtualizacion-seleccion), donde reducir el DOM visible resuelve un problema diferente al cálculo que hemos movido aquí.

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [MDN: uso de Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers).
- [MDN: `Worker.postMessage`](https://developer.mozilla.org/en-US/docs/Web/API/Worker/postMessage).
- [MDN: structured clone](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Structured_clone_algorithm).
- [web.dev: optimizar input delay](https://web.dev/articles/optimize-input-delay).
