---
id: P068-HYDRATION
title: 'Hydration en React: por qué el servidor y el navegador deben empezar con la misma vista'
published: 2026-10-17T05:01:30Z
locale: es
translationKey: react-hydration-mismatch
slug: hydration-react-discrepancias-servidor-cliente
draft: true
status: draft
level: intermedio
prerequisites: [P068]
description: 'Reproduce una discrepancia de hydration con localStorage y compara una solución que conserva la primera vista del servidor.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, react, ssr, javascript]
---

El servidor entrega una página que dice «Pedido del servidor». Cuando carga JavaScript, el navegador intenta mostrar «Pedido local» porque ha encontrado una preferencia guardada. Las dos versiones parecen razonables por separado, pero React esperaba encontrarse con el mismo contenido al empezar.

En la [entrega anterior](/posts/csr-ssr-ssg-hydration-renderizado) comparamos CSR, SSR y SSG. Ahora vamos a provocar una discrepancia de **hydration**, observar qué hace React y arreglarla sin ocultar el aviso.

## Hydration empieza con un acuerdo sobre el HTML

Con SSR, el servidor genera HTML y lo envía al navegador. Ese contenido puede verse antes de que el código del cliente haya terminado de cargar. Después, `hydrateRoot` conecta el árbol de React con el DOM existente y prepara su comportamiento interactivo.

Para hacerlo, React espera que el primer render del cliente produzca el mismo contenido que el servidor. La [documentación de `hydrateRoot`](https://react.dev/reference/react-dom/client/hydrateRoot) recomienda tratar las diferencias como errores: React no garantiza corregir todas las diferencias de atributos.

<img src="/assets/visuals/hydration-mismatch/flujo.svg" alt="El HTML dice Pedido del servidor. Si el primer render dice Pedido local hay una discrepancia; si coincide, un Effect puede consultar la preferencia después de hydration." width="900" height="500" loading="lazy" style="width:100%;height:auto" />

En este laboratorio, el servidor usa siempre el mismo valor ficticio. El navegador tiene otro valor en `localStorage`. Esa diferencia controlada permite reproducir el problema sin depender de un reloj o de una petición de red.

## Una lectura de localStorage puede cambiar el primer render

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/hydration-mismatch/app.mjs) contiene una versión deliberadamente incorrecta, identificada como `broken`:

```javascript
const initial = mode === 'broken' && typeof window !== 'undefined'
  ? (readLocalOrder() ?? SERVER_ORDER)
  : SERVER_ORDER;
const [order, setOrder] = useState(initial);
```

En el servidor no existe `window`, así que `initial` vale «Pedido del servidor». En el navegador sí existe y, si hay una preferencia, toma «Pedido local». El primer árbol del cliente ya no describe el HTML entregado.

Comprobar que `window` existe evita una excepción en el servidor, pero no resuelve la diferencia entre los resultados. Es fácil introducir problemas parecidos con `Date.now()`, `Math.random()`, formatos que dependen de la zona horaria o datos que cambiaron entre ambos renders. React enumera estos casos en la [explicación del error de hydration](https://react.dev/errors/418).

El ejemplo configura `onRecoverableError` para contar los errores recuperables. En la prueba local, React detecta una discrepancia y regenera el árbol del cliente. El botón sigue funcionando después. **Eso no significa que la discrepancia sea inocua**: rehacer contenido tiene un coste y no debemos generalizar este resultado a cualquier diferencia o versión de React.

## Mantener el valor inicial y leer después

Una solución para esta preferencia consiste en utilizar el valor del servidor también en el primer render del navegador. Una vez hidratado el componente, un **Effect** consulta el almacenamiento y actualiza la pantalla si hay un valor guardado.

Archivo: `packages/hydration-mismatch/app.mjs`, extracto de la variante `fixed`:

```javascript
const [order, setOrder] = useState(SERVER_ORDER);

useEffect(() => {
  const saved = readLocalOrder();
  if (saved !== null) setOrder(saved);
}, []);
```

El archivo compartido incorpora además la rama `broken` para que las dos rutas se puedan comparar; este extracto muestra la secuencia de la variante corregida. Los Effects no se ejecutan durante el render del servidor. Por tanto, ambas partes empiezan con «Pedido del servidor» y la lectura local ocurre después.

Esta solución tiene un coste visible: la persona puede ver primero el valor del servidor y después el local. Además, una actualización tardía podría sobrescribir un cambio del usuario si no definimos una política de prioridad. En un producto hay que decidir qué fuente es autoritativa y qué hacer cuando falla el acceso a almacenamiento. El laboratorio trata esa excepción como ausencia de preferencia; no resuelve sincronización entre pestañas ni conflictos con una API.

Otra opción es que el servidor conozca la preferencia, por ejemplo a través de una cookie apropiada, y entregue **el mismo snapshot inicial** al cliente. Eso puede evitar el cambio visual, pero obliga a diseñar bien privacidad, invalidación y cachés. No guardes información sensible en HTML público o cachés compartidas, ni interpolaciones datos sin el escape adecuado. La demo usa una constante y no implementa esa alternativa.

## Cómo reproducir el fallo

Clona el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/hydration-mismatch) y, con Node.js 24 o superior y pnpm 12, ejecuta desde `packages/hydration-mismatch`:

```bash
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile
pnpm --ignore-workspace run build
pnpm --ignore-workspace exec playwright install chromium-headless-shell
pnpm --ignore-workspace exec playwright test
pnpm --ignore-workspace run start
```

Abre `http://127.0.0.1:4191/broken`. En la consola del navegador ejecuta `localStorage.setItem('order', 'Pedido local')` y recarga. Compara el contador de errores con la ruta `/fixed`, que comparte el almacenamiento del mismo origen. El servidor solo escucha en loopback.

Las cinco pruebas pasaron en Linux con React 19.2.0, Playwright 1.56.1 y Chromium Headless Shell 141. Comprueban el HTML devuelto, la discrepancia recuperable en `broken`, la ausencia de esa discrepancia en `fixed`, el funcionamiento del botón y el caso sin preferencia guardada. También simulan un error `SecurityError` al acceder a `localStorage`: en ambas rutas se conserva el valor del servidor y el botón sigue funcionando. La simulación no comprueba una política real del navegador. El [README](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/hydration-mismatch/README.md) explica cómo se ejecutó el experimento.

No medimos tiempos, flashes visuales, tráfico real ni comportamiento en otros navegadores. `renderToString` se usa para simplificar el ejemplo: [no espera contenido ni implementa streaming](https://react.dev/reference/react-dom/server/renderToString).

## No ocultes una diferencia que puedes corregir

`suppressHydrationWarning` existe como escape para diferencias inevitables y puntuales, pero no convierte dos vistas distintas en un contrato coherente. Antes de usarlo, busca de dónde viene el valor y comprueba si puedes compartir la entrada inicial. La documentación de React advierte de sus límites y de que no debe utilizarse de forma indiscriminada.

Tampoco hace falta mover todas las lecturas a Effects: si el servidor ya tiene los datos, enviar un snapshot consistente suele ser más directo. La elección depende de cuándo existe el dato y de qué actualización posterior espera la persona.

## Ejercicio: probar una preferencia ausente

Borra la clave con `localStorage.removeItem('order')` y recarga ambas rutas. Predice primero el texto inicial y el contador: el criterio es que ambos comiencen con el valor del servidor y que no aparezca la discrepancia causada por una preferencia distinta. Después restaura el valor local y comprueba de nuevo la diferencia entre rutas.

Con la primera vista consistente, el siguiente problema es mantenerla así cuando llegan varias respuestas de red: [estado de cliente, actualizaciones optimistas y races](/posts/estado-cliente-servidor-optimismo-races).

## Referencias

Fuentes consultadas el 3 de diciembre de 2026:

- [React: `hydrateRoot` y discrepancias](https://react.dev/reference/react-dom/client/hydrateRoot).
- [React: causas del error de hydration](https://react.dev/errors/418).
- [React: `renderToString` y sus límites](https://react.dev/reference/react-dom/server/renderToString).
