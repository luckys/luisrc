---
id: P072-ENVIO
title: 'Un botón de guardar pendiente: foco, mensajes y envíos repetidos'
published: 2026-10-17T05:05:30Z
locale: es
translationKey: async-submit-focus-duplicate
slug: boton-asincrono-foco-envios-duplicados
draft: true
status: draft
level: intermedio
prerequisites: [P072, P067-ERRORES]
description: 'Compara disabled y aria-disabled y construye un envío simulado que conserva el foco e impide iniciar otro mientras espera.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, accesibilidad, react, formularios]
---

Una persona pulsa «Guardar» y tarda unos segundos en llegar una respuesta. Si no ocurre nada visible, puede volver a pulsar. Si el botón desaparece o pierde el foco, quizá tampoco sepa dónde continuar.

En la [entrega sobre componentes](/posts/componentes-design-system-contratos-estados) usamos un botón nativo desactivado durante el envío. Ahora compararemos esa opción con otra que mantiene el botón en el recorrido de teclado. Ninguna sustituye la protección de la operación en el servidor.

## Primero decide qué debe ocurrir durante la espera

El ejemplo tendrá cuatro comportamientos: iniciar una operación, comunicar que está pendiente, evitar que otra activación inicie un segundo trabajo y anunciar el resultado. Si hay un rechazo conocido, permitirá volver a intentarlo.

La acción es ficticia: espera un segundo y devuelve una confirmación o un rechazo elegido en pantalla. No hay petición HTTP ni pedido guardado. Así podemos observar la interfaz sin confundir su comportamiento con una garantía de backend.

<img src="/assets/visuals/async-submit/estados.svg" alt="Desde listo se inicia el guardado. Mientras está pendiente no se inicia otro. La confirmación o el rechazo permiten volver a enviar." width="900" height="450" loading="lazy" style="width:100%;height:auto" />

[Prueba la demo interactiva](/assets/interactive/async-submit/index.html). Elige confirmación o rechazo y activa Guardar con ratón o teclado. El contador indica cuántas operaciones simuladas se han iniciado en esa instancia.

## Disabled y aria-disabled no hacen lo mismo

Un botón con el atributo HTML **`disabled`** deja de poder activarse mediante los mecanismos normales del navegador y se retira de la navegación habitual con Tab. Es una opción sencilla para impedir temporalmente la activación del control. Hay que comprobar qué experiencia de foco produce en la interfaz concreta.

**`aria-disabled="true"`** comunica que el control no está disponible, pero no bloquea por sí solo sus eventos ni lo elimina del orden de foco. Si elegimos conservar el botón enfocable, tenemos que impedir la acción mediante código, explicar el estado y proporcionar estilos adecuados. [MDN detalla esta diferencia](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-disabled).

No hay que usar `aria-disabled` automáticamente en todos los botones. Para muchas pantallas, `disabled` nativo será suficiente y tendrá menos comportamiento que mantener. En este ejercicio elegimos `aria-disabled` para estudiar el caso en que se quiere conservar el foco durante una espera corta.

## Proteger el envío del formulario completo

Un formulario puede enviarse desde el botón o pulsando Enter en un campo. Por eso el control de repetición está en **`onSubmit`**, no únicamente en un handler de click. La demo conserva el nombre «Guardar pedido» y muestra «Guardando pedido…» en un mensaje separado con `role="status"`.

Archivo: `packages/async-submit/App.jsx`, extracto del handler:

```jsx
async function handleSubmit(event) {
  event.preventDefault();
  if (inFlight.current) return;
  inFlight.current = true;
  setPending(true);
  try {
    await simulateSave(outcome);
    setMessage('Pedido guardado en la simulación.');
  } catch {
    setMessage('No se pudo guardar. Puedes volver a intentarlo.');
  } finally {
    inFlight.current = false;
    setPending(false);
  }
}
```

El [archivo completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/async-submit/App.jsx) también actualiza el mensaje pendiente y el contador de la demo. El botón utiliza `aria-disabled={pending}` para reflejar el estado; no confiamos en ese atributo para detener el envío.

La referencia `inFlight` actúa como una guarda local que se establece inmediatamente antes del trabajo asíncrono. `pending` es estado de React y permite actualizar la interfaz. Cambiar una ref no provoca un render, por eso no la usamos por sí sola para mostrar el estado. La [documentación de `useRef`](https://react.dev/reference/react/useRef) explica esa diferencia.

El control pertenece a esta instancia del componente. Otra pestaña, otra instancia o un cliente distinto pueden iniciar su propia operación. Para una acción que no debe duplicarse, el backend necesita su propio contrato de [idempotencia](/posts/idempotencia-api-claves-efectos).

## Informar del resultado sin esconder el error

El estado pendiente ofrece una señal de que se está trabajando. Al terminar, el mensaje cambia a confirmación o rechazo. En el caso de rechazo, el botón vuelve a estar disponible y la persona puede decidir si reintenta.

Ese rechazo es explícito y simulado. En una aplicación real, un timeout o una conexión interrumpida pueden dejar el resultado desconocido: el servidor podría haber completado la operación. En ese caso no conviene asegurar «no se guardó» sin consultar el contrato y reconciliar el estado. El [artículo sobre fallos parciales](/posts/fallos-parciales-timeout-resultado-desconocido) explica por qué.

La región `status` pretende comunicar cambios sin mover el foco, pero su anuncio depende del navegador y de la tecnología de asistencia. Además de probar la ruta de teclado, hay que comprobar la experiencia con las combinaciones que use el público de la aplicación.

## Reproducir la prueba

Clona el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/async-submit). Con Node.js 24 o superior, pnpm 12 y Python 3, desde `packages/async-submit`:

```bash
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
pnpm --ignore-workspace run build
pnpm --ignore-workspace exec playwright install chromium-headless-shell
pnpm --ignore-workspace exec playwright test
```

Las dos pruebas pasaron en Linux con Playwright 1.56.1 y Chromium Headless Shell 141. Una activa el botón con Enter, comprueba el foco y lanza dos `requestSubmit()` mientras espera; el contador permanece en uno. La otra comprueba el rechazo y un nuevo intento. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/async-submit/README.md) documenta las versiones y la incidencia de extracción del navegador.

Las pruebas no incluyen otros navegadores ni lectores de pantalla y no certifican WCAG. Tampoco simulan dos clientes, una petición real o una caída del servidor.

## Ejercicio: comprobar el envío desde un campo

Añade al formulario un campo de texto con su etiqueta. Con el foco en ese campo, pulsa Enter y verifica que se inicia una sola operación. Mientras está pendiente, intenta enviar de nuevo y comprueba que el contador sigue en uno. Después prueba qué ocurre con `disabled` nativo y compara el recorrido de foco; documenta qué opción elegirías para esa pantalla y por qué.

La serie continúa con [una tabla en Storybook y sus pruebas visuales](/posts/storybook-tablas-pruebas-regresion-visual), donde una captura complementa las comprobaciones de comportamiento sin sustituirlas.

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [MDN: `aria-disabled`](https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-disabled).
- [React: `useRef`](https://react.dev/reference/react/useRef).
- [W3C WAI: notificaciones de formularios](https://www.w3.org/WAI/tutorials/forms/notifications/).
