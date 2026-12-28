---
id: P069
title: 'Estado de cliente y servidor: búsquedas sin carreras y cambios optimistas'
published: 2026-10-17T05:02:00Z
locale: es
translationKey: frontend-server-state-races
slug: estado-cliente-servidor-optimismo-races
draft: true
status: draft
level: intermedio
prerequisites: [P068, API-HTTP]
description: 'Distingue estado local y remoto, evita respuestas antiguas y entiende cuándo un rollback visual deja de ser seguro.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, react, typescript, concurrencia]
---

Buscas «entrega», cambias enseguida a «entrega urgente» y la pantalla termina mostrando la primera consulta. Las dos peticiones fueron correctas. El error está en permitir que cualquier respuesta escriba sobre la vista actual.

La pantalla ya [se renderiza e hidrata](/posts/csr-ssr-ssg-hydration-renderizado). Ahora necesitamos decidir quién es dueño de cada dato y qué resultados todavía tienen derecho a cambiarlo. Conviene conocer también los [contratos HTTP](/posts/contratos-http-recursos-operaciones).

## No todo el estado necesita el mismo tratamiento

El texto sin enviar de un formulario es **local state**. Una preferencia usada por varias pantallas podría ser estado compartido. El pedido confirmado pertenece al **server state**: el cliente mantiene una copia que puede quedarse antigua.

Poner las tres cosas en un store global no resuelve sus diferencias. El pedido necesita identidad, política de actualización y tratamiento de conflictos; abrir un menú no suele necesitar nada de eso.

Para una caché de consultas, la clave debe representar la consulta completa: recurso, tenant, filtros, orden y página. Tras una mutación, hay que actualizar o **invalidar** las vistas afectadas. Invalidar significa dejar de tratarlas como actuales y provocar su recuperación según la política elegida, no borrar arbitrariamente todo el estado de la aplicación.

## Abortar trabajo e ignorar resultados son defensas distintas

En el laboratorio, **LatestRequest** aborta la solicitud anterior mediante **AbortController**. Además, asigna una generación a cada búsqueda y solo permite publicar el resultado de la generación vigente.

La segunda defensa sigue siendo útil si un adaptador no atiende la señal o si el trabajo ya terminó. La [API de cancelación](https://developer.mozilla.org/en-US/docs/Web/API/AbortController) permite interrumpir operaciones que la soportan; no deshace una mutación que el servidor ya aplicó.

Archivo: `realtime-frontend/src/state.ts`, invalidación explícita de una búsqueda.

```typescript
  cancel() {
    ++this.generation
    this.controller?.abort()
  }
```

El componente llama a esa cancelación al cambiar la consulta o desmontarse. Usamos un **Effect** para sincronizar con la petición externa, no para copiar constantemente estado que puede calcularse durante el render. React explica este [patrón y sus límites](https://react.dev/reference/react/useEffect).

La prueba unitaria controla cuándo termina cada promesa. Hace llegar primero la respuesta nueva y después la antigua, y exige que permanezca la nueva. Otra comprueba un adaptador que ignora la cancelación. No dependemos de «esperar unos milisegundos y tener suerte».

<img src="/assets/visuals/frontend-series/P069.svg" alt="Un cambio optimista muestra el nombre nuevo mientras el servidor valida la versión; el éxito usa el valor confirmado y el rechazo solo restaura si no hubo otro cambio." width="855" height="865" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/frontend-series/P069.svg).

## Distinguir una respuesta antigua de un fallo actual

En una prueba determinista arrancamos tres búsquedas sin resolverlas. Los adaptadores simulados ignoran la señal de cancelación para aislar la segunda defensa: las promesas se resuelven en orden inverso y solo se publica la tercera.

| Momento | Generación vigente | Resultado |
| --- | --- | --- |
| Comienzan las búsquedas A, B y C | C | A y B han quedado invalidadas. |
| Termina C | C | Se publica C. |
| Terminan B y A | C | Sus resultados se descartan, aunque el adaptador haya ignorado el aborto. |

Otro test comprueba que un fallo de la petición vigente se propaga al componente, mientras que uno de una generación antigua se ignora. Después invalida una petición pendiente y verifica que su resolución tardía no publica. Esto evita el extremo contrario: esconder todos los errores solo porque hay cancelaciones.

La prueba de navegador cubre otra frontera. Retiene la respuesta de una búsqueda antigua hasta que se ha solicitado y completado una nueva; después libera la antigua y comprueba que la lista conserva el resultado vigente. En ese recorrido `fetch` recibe una señal real de aborto y la respuesta retenida puede no llegar al componente. Por eso el navegador y el test unitario aportan evidencias distintas: el primero ejercita el flujo React y el segundo comprueba expresamente un adaptador que ignora `AbortSignal`.

No se ha simulado aquí que un servidor cancele trabajo ya iniciado ni que un desmontaje impida todos los efectos secundarios de un adaptador externo. La garantía de `LatestRequest` se refiere a qué resultado entrega a su callback en este proceso. Para operaciones que cambian datos, cancelar la espera tampoco demuestra que el servidor haya deshecho el cambio.

## Optimistic update significa mostrar una hipótesis

Al guardar un nombre, podemos mostrarlo inmediatamente mientras esperamos confirmación. Esa es una **optimistic update**. Si el servidor rechaza la operación, la pantalla necesita explicar el rechazo y recuperar una representación coherente.

Archivo: `realtime-frontend/src/state.ts`, función completa de la demo.

```typescript
export async function optimisticRename(
  get: () => Order,
  set: (order: Order) => void,
  name: string,
  save: (order: Order) => Promise<Order>,
) {
  const previous = get()
  const optimistic = { ...previous, name }
  set(optimistic)
  try {
    const canonical = await save(optimistic)
    if (get() === optimistic) set(canonical)
  } catch (error) {
    // No restaurar un snapshot sobre un valor que ya ha cambiado por otro camino.
    if (get() === optimistic) set(previous)
    throw error
  }
}
```

`Order` contiene identificador, nombre y versión. El adaptador HTTP envía esa versión; el servidor de laboratorio rechaza una revisión antigua. La interfaz bloquea un segundo guardado mientras espera el primero.

La comparación por referencia impide que este rollback pise una actualización posterior en **este modelo inmutable**. No es un algoritmo general para mutaciones simultáneas, caches normalizadas o ediciones en varios campos.

## Un rechazo conocido y un timeout no significan lo mismo

En un conflicto explícito sabemos que el servidor rechazó ese cambio. Ante una conexión cortada, podría haberlo aplicado antes de perder la respuesta. Revertir la vista no demuestra revertir el servidor.

Para una operación importante, recupera el estado autoritativo o consulta su identidad. En acciones irreversibles, mostrar un estado pendiente suele ser más honesto que anticipar éxito. El problema enlaza con los [resultados desconocidos](/posts/fallos-parciales-timeout-resultado-desconocido).

Para una aplicación real evaluaría una biblioteca de query caching antes de ampliar esta miniimplementación. [TanStack Query](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates) documenta cancelación de refetches, snapshots e invalidación alrededor de una actualización optimista. También permite recuperar datos en lugar de intentar un rollback local complejo.

## Código del artículo

Consulta los [archivos y pruebas de este post](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/p069/README.md). Clona el repositorio y ejecuta los comandos del artículo desde la raíz:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
```

## Garantías y límites

[El laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/realtime-frontend/src/state.ts) prueba selección de la respuesta vigente, rollback, confirmación y conservación de una revisión más reciente. El servidor vive en memoria: reiniciarlo elimina los pedidos modificados. No implementa autenticación, caché multiusuario ni recuperación duradera tras timeout.

Desde la raíz, tras instalar dependencias y Chromium siguiendo el [README del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/realtime-frontend/README.md), ejecuta:

```bash
pnpm --filter @luisrc-examples/realtime-frontend test
pnpm --filter @luisrc-examples/realtime-frontend exec playwright test --grep "optimismo|búsqueda"
```

Pasaron nueve pruebas unitarias y tres de navegador con Playwright 1.56.1 y Chromium Headless Shell 151 en Linux; también pasó la comprobación de TypeScript.

## Ejercicio: una respuesta que llega demasiado tarde

Amplía la prueba de navegador para desmontar la vista mientras hay una petición pendiente y comprueba que la respuesta tardía no altera la siguiente vista. Después crea un adaptador que ignore el aborto y verifica por separado que `cancel()` impide llamar al callback de la generación anterior.

En la siguiente entrega veremos [qué ocurre cuando hay varias actualizaciones optimistas pendientes](/posts/actualizaciones-optimistas-concurrentes-respuestas). Después podremos [medir qué parte de la interacción sigue siendo lenta](/posts/rendimiento-frontend-medir-antes-optimizar).

## Referencias

- [MDN: AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController).
- [React: useEffect y recuperación de datos](https://react.dev/reference/react/useEffect).
- [React: cuándo no necesitas un Effect](https://react.dev/learn/you-might-not-need-an-effect).
- [TanStack Query: optimistic updates](https://tanstack.com/query/latest/docs/framework/react/guides/optimistic-updates).

Fuentes consultadas el 17 de octubre de 2026. La demo no utiliza TanStack Query: muestra el mecanismo mínimo y sus límites.
