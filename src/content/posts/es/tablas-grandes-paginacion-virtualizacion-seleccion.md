---
id: P071
title: 'Tablas grandes: paginación, virtualización y qué significa seleccionar todo'
published: 2026-10-17T05:04:00Z
locale: es
translationKey: frontend-large-tables
slug: tablas-grandes-paginacion-virtualizacion-seleccion
draft: true
status: draft
level: intermedio
prerequisites: [P070, API-EVOLUTION]
description: 'Diseña vistas de muchos registros sin confundir paginación con virtualización ni selección visible con una operación sobre todo el filtro.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: [frontend, tablas, accesibilidad, paginacion]
---

La tabla muestra 20 entregas y el usuario pulsa «Seleccionar todo». ¿Ha seleccionado esas 20, las 100.000 del sistema o todas las que cumplen el filtro, incluidas las que todavía no se han creado? Un checkbox aparentemente sencillo puede esconder tres contratos distintos.

Después de [medir el coste de montar demasiadas filas](/posts/rendimiento-frontend-medir-antes-optimizar), necesitamos separar volumen de datos, volumen de DOM y alcance de las acciones. Conviene revisar también la [paginación por cursor](/posts/evolucion-api-paginacion-contratos).

## Paginación y virtualización resuelven problemas diferentes

La **server pagination** limita qué registros recuperamos. El servidor filtra y ordena antes de devolver una página. En el laboratorio conserva 100.000 entregas ficticias y entrega 20 por petición. La página siguiente recupera otro grupo.

La **virtualization** limita qué filas están montadas en el DOM. Puede usarse con una colección local o con datos recuperados por páginas. No implica por sí sola descargar menos información.

La demo virtual no descarga 100.000 objetos: calcula el texto de las posiciones visibles. Es una simplificación deliberada para estudiar la ventana. La vista paginada sí consulta el endpoint de entregas. Ninguna simula una base de datos de producción.

<img src="/assets/visuals/frontend-series/P071.svg" alt="Un conjunto de 100.000 entregas puede consultarse por páginas de 20 y mostrarse en tabla nativa; una ventana virtual limita nodos, pero no define cómo se recuperan los datos." width="826" height="652" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/frontend-series/P071.svg).

## Una ventana necesita geometría y margen

Para filas de altura fija, la primera posición visible es aproximadamente `floor(scrollTop / rowHeight)`. Montamos además algunas filas antes y después, el **overscan**, para reducir apariciones durante el scroll.

Archivo: `realtime-frontend/src/data.ts`, cálculo del intervalo tras validar los argumentos.

```typescript
const first = Math.min(total, Math.floor(scrollTop / rowHeight))
return {
  start: Math.max(0, first - overscan),
  end: Math.min(total, Math.ceil((scrollTop + height) / rowHeight) + overscan),
}
```

El extremo `end` no está incluido. Con altura de 320 píxeles, filas de 32 y overscan de 2, al principio montamos 12 filas. Las pruebas comprueban principio, final y colección vacía. Si el texto cambia la altura real, este cálculo deja de describir la pantalla: una biblioteca con medición dinámica puede ser una mejor elección.

La virtualización complica buscar con el navegador, navegar con tecnologías de asistencia y mantener foco sobre elementos desmontados. Por eso ofrecemos una alternativa paginada con tabla HTML. No declaramos «accesible» una lista solo porque tenga `tabIndex`.

## Filtrar y ordenar debe tener significado global

Ordenar únicamente las 20 filas descargadas no equivale a ordenar las 100.000. El contrato tiene que indicar qué parte del conjunto se ha consultado y con qué criterio.

En datos que cambian, un orden necesita desempate estable, por ejemplo `(created_at, id)`. **Keyset pagination** evita algunos problemas de desplazamiento y coste del offset, pero no crea automáticamente un snapshot inmutable. El artículo de contratos desarrolla esa diferencia.

El servidor de esta demo usa índices de página sobre una colección fija para mantener el experimento pequeño. No demuestra coste constante en SQL ni comportamiento bajo inserciones concurrentes. Para trasladarlo a datos vivos habría que probar esas condiciones.

## Seleccionar un filtro es distinto de enumerar IDs

Una selección explícita conserva identificadores concretos. Una selección global puede conservar una descripción del filtro y excepciones.

Archivo: `realtime-frontend/src/data.ts`, tipos del modelo de selección.

```typescript
export type Selection =
  | { kind: 'explicit'; ids: Set<string> }
  | { kind: 'all'; filter: string; excluded: Set<string> }
```

El helper considera seleccionado un registro de la selección global si coincide la clave del filtro y no está excluido. En la vista, cambiar el filtro descarta la selección anterior: no arrastramos silenciosamente «todo» a otra consulta.

Para ejecutar una acción masiva real, el servidor debe volver a autorizar y definir el conjunto: ¿evaluación al iniciar el trabajo o snapshot congelado con IDs? Una cadena `pending@v1` no implementa ese snapshot. Aquí representa una identidad didáctica; el contrato de backend queda por construir.

Si llegan **streaming updates**, mover filas bajo el cursor puede ser molesto. Una alternativa es avisar de cambios disponibles y dejar que el usuario refresque. Para acciones destructivas conviene mostrar cantidad, alcance y confirmación antes de encolar trabajo.

## Prueba la selección con 100.000 entregas ficticias

La vista paginada permite elegir todas las filas visibles o todas las que coinciden con el filtro. Si seleccionas el conjunto completo y después desmarcas una fila, guarda esa excepción en lugar de enumerar los 50.000 IDs del filtro «Pendientes»:

```typescript
// Al seleccionar todas las coincidencias del filtro actual:
setSelection({ kind: 'all', filter, excluded: new Set() })

// Al desmarcar una fila de esa selección:
const excluded = new Set(current.excluded)
excluded.add(id)
return { ...current, excluded }
```

Con los datos fijos del laboratorio, los identificadores impares representan pendientes y los pares, entregadas; así «Pendientes» encuentra 50.000 filas. Al seleccionar todas y excluir `d1`, el contador muestra 49.999; al pasar de página, las demás siguen seleccionadas. Al cambiar a «Entregadas», la selección se limpia y el contador vuelve a cero. La prueba también selecciona solo las 20 filas de la nueva página.

La nueva prueba recorre también dos exclusiones en páginas distintas y vuelve a seleccionar solo la segunda página:

| Acción | Excepciones conservadas | Contador |
| --- | --- | --- |
| Seleccionar todas las pendientes | Ninguna | 50.000 |
| Desmarcar `d1`, en la primera página | `d1` | 49.999 |
| Desmarcar `d41`, en la segunda | `d1`, `d41` | 49.998 |
| Seleccionar de nuevo la segunda página | `d1` | 49.999 |

La acción de seleccionar una página quita de las exclusiones solo los identificadores visibles en esa página. Al regresar a la primera, `d1` sigue desmarcada. Esto conserva la intención expresada entre páginas sin materializar los 50.000 identificadores en el cliente. La prueba usa clics y comprobaciones de estado en Chromium; la ruta de teclado para seleccionar una página y excluir una fila se comprueba por separado en [accesibilidad](/posts/frontend-accesible-semantica-teclado-foco).

El filtro y la página se consultan en el servidor de fixtures, que conserva la colección en memoria. Si una respuesta anterior llega después de cambiar el filtro, la vista la ignora mediante cancelación y una versión de solicitud. El test de navegador fuerza ese orden para comprobar que no aparece el resultado antiguo.

Este comportamiento funciona sobre una colección **fija**. El filtro guardado en el cliente no congela una consulta real ni autoriza acciones: si los registros cambian, hay que definir en el servidor qué conjunto se selecciona y cuándo. El laboratorio muestra selección, pero no ejecuta una acción masiva.

## La tabla no tiene que convertirse en una hoja de cálculo

El componente utiliza `caption`, cabeceras y filas normales. Un patrón ARIA **grid** exige otra interacción. WAI distingue el [patrón table](https://www.w3.org/WAI/ARIA/apg/patterns/table/) de los widgets que gestionan navegación entre celdas.

Al completar una navegación hacia delante, enfocamos el título de la nueva página. Un estado de carga y un mensaje de error explican qué ocurre. Cada checkbox tiene una etiqueta con el identificador de su fila y el contador anuncia la selección. Los controles modifican solo el estado de la interfaz; no disparan una operación de backend.

## Código del artículo

Consulta los [archivos y pruebas de este post](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/p071/README.md). Clona el repositorio y ejecuta los comandos del artículo desde la raíz:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples
```

## Garantías y límites

[El laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/realtime-frontend/src/data.ts) prueba DOM acotado con 100.000 posiciones, páginas de 20 y selección por filtro en Chromium. No implementa cursor persistente, acciones masivas, filtros SQL o una lista virtual apta para cualquier tecnología de asistencia.

Desde la raíz, tras instalar dependencias y Chromium siguiendo el [README del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/realtime-frontend/README.md):

```bash
pnpm --filter @luisrc-examples/realtime-frontend test
pnpm --filter @luisrc-examples/realtime-frontend exec playwright test --grep "virtualización|paginación|selección masiva|filtro ignora"
```

Las cinco pruebas de navegador seleccionadas pasaron en Linux con Playwright 1.56.1 y Chromium Headless Shell 151. La prueba de reponer una página no simula modificaciones simultáneas de la colección ni una acción masiva en el servidor.

## Ejercicio: cambiar el filtro sin cambiar la intención

Amplía la prueba para excluir una tercera fila en otra página y volver a seleccionar únicamente esa página. Explica qué debería cambiar si el servidor permitiera insertar o modificar entregas mientras dura la selección, y por qué el contador local ya no bastaría para confirmar una acción.

La siguiente entrega profundiza en [selección masiva, snapshots y permisos](/posts/seleccion-masiva-filtros-snapshot-permisos). Después veremos cómo [extraer componentes sin esconder estos contratos](/posts/componentes-design-system-contratos-estados).

## Referencias

- [WAI: patrón de tabla](https://www.w3.org/WAI/ARIA/apg/patterns/table/).
- [React: renderizar listas y conservar identidad](https://react.dev/learn/rendering-lists).
- [PostgreSQL: LIMIT y OFFSET](https://www.postgresql.org/docs/18/queries-limit.html).

Fuentes consultadas el 17 de octubre de 2026. Los 100.000 registros son fixtures locales, no datos de clientes.
