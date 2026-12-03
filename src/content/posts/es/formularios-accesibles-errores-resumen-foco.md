---
id: P067-ERRORES
title: 'Errores de formulario accesibles: qué corregir y dónde encontrarlo'
published: 2026-10-17T05:00:30Z
locale: es
translationKey: accessible-form-error-summary
slug: formularios-accesibles-errores-resumen-foco
draft: true
status: draft
level: intermedio
prerequisites: [P067]
description: 'Construye un resumen de errores con enlaces, mensajes asociados a cada campo y una gestión predecible del foco.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, accesibilidad, formularios, javascript]
---

Pulsas «Guardar» y el formulario sigue en la pantalla. Un borde rojo rodea dos campos, pero no sabes qué falla. Si no distingues el color o navegas con teclado, encontrar el problema puede resultar todavía más difícil.

En el [artículo anterior](/posts/frontend-accesible-semantica-teclado-foco) vimos etiquetas, botones y foco. Ahora vamos a añadir una forma de explicar **qué hay que corregir**, llevar a la persona hasta cada campo y confirmar el resultado. El ejemplo utiliza datos ficticios y no envía ningún pedido.

## Un error necesita una explicación y un destino

Un borde de color puede ayudar a localizar un campo, pero no explica el problema por sí solo. Un mensaje como «Escribe una dirección de correo» indica qué falta; un enlace al campo permite ir directamente a corregirlo.

En un formulario pequeño podríamos llevar el foco al primer campo incorrecto. En uno largo, un **resumen de errores** permite conocer todos los problemas antes de recorrerlos. W3C describe ambas alternativas en sus [recomendaciones para notificar errores](https://www.w3.org/WAI/tutorials/forms/notifications/). Elegimos el resumen porque nuestro ejemplo quiere mostrar varios errores a la vez.

<img src="/assets/visuals/form-errors/flujo.svg" alt="Al revisar los datos, los errores llevan el foco a un resumen con enlaces y mensajes asociados. Si no hay errores aparece una confirmación sin mover el foco." width="800" height="470" loading="lazy" style="width:100%;height:auto" />

[Prueba el formulario interactivo](/assets/interactive/form-errors/index.html). Envía los dos campos vacíos, sigue un enlace del resumen y vuelve a enviar después de corregirlos. Los mensajes se actualizan al enviar, no mientras escribes.

## Relacionar cada campo con su mensaje

El campo tiene una etiqueta visible y una ayuda permanente. Cuando hay un error, el programa añade el identificador del mensaje a **aria-describedby** y marca el campo con **aria-invalid**. Así la relación no depende de la posición visual del texto.

Archivo: `packages/form-errors/index.html`, fragmento del campo de correo:

```html
<label for="email">Correo de contacto</label>
<input id="email" name="email" type="email" required aria-describedby="email-help">
<p id="email-help">Por ejemplo, nombre@ejemplo.com.</p>
<p id="email-error" class="error" hidden></p>
```

La ayuda y el error tienen identificadores distintos. En un envío fallido, el atributo pasa a contener `email-help email-error`; al corregir y volver a enviar, se retira la referencia al error y `aria-invalid`. No marcamos como incorrecto un campo que todavía no se ha intentado enviar.

La etiqueta sigue siendo el nombre del campo. **aria-describedby** añade una descripción; no sustituye al `label`. El mensaje también permanece visible para quienes no utilizan tecnologías de asistencia.

## Llevar el foco al resumen sin perder el contexto

El resumen contiene un título con `tabindex="-1"`: podemos darle foco desde JavaScript sin añadirlo a la secuencia normal de Tab. Cada elemento de la lista enlaza con el `id` de un campo. Al activarlo, el navegador puede llevar allí a la persona para corregirlo.

Archivo: `packages/form-errors/app.mjs`, extracto del handler:

```javascript
summary.hidden = !Object.keys(errors).length;
if (!summary.hidden) title.focus();
else status.textContent = 'Datos correctos para el ejemplo. No se ha enviado ningún pedido.';
```

El código completo también construye los enlaces y actualiza cada campo. El resumen no es un diálogo: no bloquea la página ni atrapa el foco. Cuando todo es correcto, un elemento con **role="status"** anuncia el resultado sin trasladar el foco de nuevo. La experiencia exacta de los anuncios depende de la combinación de navegador y tecnología de asistencia, por lo que hay que probarla con las herramientas que use el público de la aplicación.

## Validación nativa o mensajes propios

Los atributos `required` y `type="email"` permiten al navegador comprobar restricciones y mostrar sus propios avisos. Es una opción razonable para formularios sencillos. Si necesitamos un resumen personalizado, debemos implementar y mantener la experiencia completa: mensajes, asociaciones, foco y corrección.

En la demo, el HTML conserva sus restricciones nativas. El script activa `form.noValidate = true` **después** de registrar el handler; así puede mostrar el resumen propio cuando se envía el formulario. La [documentación de MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Constraint_validation) distingue la validación interactiva del navegador de las comprobaciones que hace una aplicación. En esta demo el botón permanece deshabilitado hasta que carga el script, porque no hay backend que procese el formulario. Una aplicación real debería ofrecer una alternativa funcional sin JavaScript cuando sus requisitos lo exijan.

Archivo: `packages/form-errors/validation.mjs`:

```javascript
export function validate({ name, email }) {
  const errors = {};
  if (!name.trim()) errors.name = 'Escribe el nombre del pedido.';
  const address = email.trim();
  if (!address) errors.email = 'Escribe una dirección de correo.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    errors.email = 'Escribe una dirección con el formato nombre@ejemplo.com.';
  }
  return errors;
}
```

La expresión es una regla deliberadamente sencilla para el ejercicio. Puede rechazar direcciones válidas; tampoco verifica que exista el buzón. En un producto hay que acordar la regla con el servidor y evitar rechazos innecesarios. La validación en el navegador mejora la interacción, pero **el servidor debe validar de nuevo** los datos que recibe.

## Qué comprueba el laboratorio

El [código completo y sus pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/form-errors) están en el repositorio de ejemplos. Con Node.js 24 o superior, desde su raíz:

```bash
node --test packages/form-errors/tests/*.test.mjs
```

La ejecución local pasó cuatro pruebas de la función de validación: campos vacíos, espacios exteriores, formato incompleto y nombre compuesto solo de espacios. También pasaron dos pruebas con Playwright 1.56.1 y Chromium Headless Shell 141 en Linux: una recorre con Tab y Enter el resumen, corrige los campos y vuelve a enviar; la otra comprueba que no se envía el formulario con JavaScript desactivado. El [README del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/form-errors/README.md) explica cómo reproducirlas y una incidencia de extracción del navegador en el entorno utilizado.

Para revisar la interacción, abre la demo y recorre el formulario con Tab y Enter. Comprueba que el foco llega al resumen tras enviar con errores, que cada enlace conduce al campo indicado y que el mensaje desaparece cuando corriges y envías de nuevo. Después prueba con los navegadores y lectores de pantalla relevantes para tu producto; las pruebas realizadas no comprueban lectores de pantalla y no certifican conformidad con [WCAG 2.2](https://www.w3.org/WAI/WCAG22/quickref/).

## Ejercicio: añadir un tercer campo

Añade un campo obligatorio «Referencia» con su etiqueta, ayuda y error. Al enviar los tres campos vacíos, el resumen debe contener tres enlaces; cada uno debe llevar al campo correspondiente. Tras completarlos y enviar otra vez, no debe quedar ningún mensaje de error ni ningún campo marcado con `aria-invalid`. Añade pruebas de la regla antes de modificar la función y verifica también el recorrido con teclado.

El siguiente artículo de la serie compara [CSR, SSR y SSG](/posts/csr-ssr-ssg-hydration-renderizado), y explica qué recibe el navegador antes de que la interfaz sea interactiva.

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [W3C WAI: notificación de errores en formularios](https://www.w3.org/WAI/tutorials/forms/notifications/).
- [W3C WAI: etiquetas de formularios](https://www.w3.org/WAI/tutorials/forms/labels/).
- [MDN: validación de restricciones](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Constraint_validation).
- [WCAG 2.2: referencia rápida](https://www.w3.org/WAI/WCAG22/quickref/).
