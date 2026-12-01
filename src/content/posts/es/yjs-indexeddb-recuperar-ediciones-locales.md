---
id: FRONTEND-YJS-INDEXEDDB
title: 'Yjs e IndexedDB: recuperar ediciones locales de dos pestañas'
published: 2026-10-17T05:07:30Z
locale: es
translationKey: frontend-yjs-indexeddb-recovery
slug: yjs-indexeddb-recuperar-ediciones-locales
draft: true
status: draft
level: avanzado
prerequisites: [P074]
description: 'Guarda actualizaciones Yjs en IndexedDB y comprueba qué puede recuperarse después de cerrar dos pestañas, sin confundir persistencia local con copia remota.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: ['yjs', 'indexeddb', 'offline', 'crdt', 'testing']
---

Dos pestañas editan una nota sin intercambiar sus cambios. Si cada una guarda un snapshot completo en la misma clave de `localStorage`, la última escritura puede sustituir la otra antes de que los documentos se combinen.

En [CRDT y Yjs](/posts/crdt-yjs-offline-convergencia) vimos esa limitación. Ahora usaremos `y-indexeddb` para conservar actualizaciones locales y probaremos un caso concreto: cerrar las dos pestañas después de guardar y recuperar ambas ediciones en una tercera.

## El documento y el almacenamiento tienen trabajos distintos

**Yjs** representa las operaciones del documento y permite combinarlas. **IndexedDB** guarda datos en el navegador, asociados a un origen. El proveedor `y-indexeddb` conecta ambas piezas: escucha actualizaciones del documento y carga las guardadas cuando se abre de nuevo.

```js
import * as Y from 'yjs'
import { IndexeddbPersistence } from 'y-indexeddb'

const doc = new Y.Doc()
const note = doc.getText('note')
const persistence = new IndexeddbPersistence('offline-note-lab', doc)

await persistence.whenSynced
render(note.toString())
```

La espera inicial permite cargar lo que el proveedor encuentra antes de habilitar la edición en este ejemplo. `whenSynced` se refiere a esa sincronización inicial; no es una confirmación pública de que cada edición posterior haya llegado al almacenamiento. [Yjs: soporte offline](https://docs.yjs.dev/getting-started/allowing-offline-editing).

<img src="/assets/visuals/realtime-frontend/yjs-indexeddb-recuperacion.svg" alt="Dos pestañas editan A y B sin comunicación en vivo; las actualizaciones quedan en IndexedDB y una tercera pestaña recupera ambas tras el cierre controlado." width="1020" height="320" loading="lazy" style="width:100%;height:auto" />

No añadimos aquí un proveedor de red ni `BroadcastChannel`. Por eso las pestañas abiertas no reciben los cambios de la otra en vivo. El experimento se centra en qué puede recuperar un nuevo documento desde el almacenamiento compartido del mismo origen.

## Dos ediciones independientes y una recuperación

La prueba abre dos páginas en un mismo contexto de Chromium. Ambas terminan su carga inicial antes de escribir:

1. La primera añade `A` y sigue mostrando `A`.
2. La segunda añade `B` y sigue mostrando `B`.
3. La prueba espera a que se complete una transacción de observación de IndexedDB y cierra las dos páginas.
4. Una tercera página abre el mismo origen, carga el documento y comprueba que contiene `A` y `B` una vez cada una.
5. Una recarga conserva ese resultado dentro del mismo contexto de navegador.

En la ejecución archivada, Chromium 141.0.7390.37 recuperó `BA`. La prueba también aceptaría `AB`: no hemos definido una preferencia de negocio para ordenar inserciones concurrentes. El orden concreto de una ejecución no es una regla que deba imponerse a las demás.

## Por qué la prueba espera antes de cerrar

Una escritura de IndexedDB es asíncrona. Si cerramos una pestaña inmediatamente después de editar, el experimento podría interrumpir trabajo pendiente y no sabríamos qué llegó a persistirse.

Para controlar este caso, la prueba abre una transacción de lectura después de las escrituras programadas por el proveedor y espera a que termine:

```js
const transaction = persistence.db.transaction(['updates'], 'readonly')
transaction.oncomplete = () => resolve()
transaction.onerror = () => reject(transaction.error)
transaction.objectStore('updates').count()
```

Es una **barrera específica del test**: usa el nombre interno `updates` de la versión 9.0.12 de `y-indexeddb`. No es una API general que debas copiar como confirmación de guardado para usuarios. Tampoco simula un corte de energía ni demuestra que el navegador haya protegido los datos frente a cualquier fallo. [IndexedDB y sus transacciones](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB).

## Reproduce la prueba

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/yjs-indexeddb-lab) incluye una página mínima, la prueba y el resultado sintético:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/yjs-indexeddb-lab
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile --config.strict-dep-builds=false
pnpm --ignore-workspace exec playwright install chromium --only-shell
node --test lab.test.mjs
```

El servidor escucha en `127.0.0.1` con un puerto efímero y la prueba crea un contexto de navegador aislado. Puede indicarse un Chromium compatible mediante `LAB_CHROMIUM`; el README explica el navegador utilizado en la ejecución archivada.

Para abrir la página manualmente, ejecuta `node demo.mjs` y usa la URL que imprime. El puerto cambia en cada arranque: como el puerto forma parte del origen, reiniciar ese servidor puede hacer que el navegador vea otro almacenamiento. La prueba mantiene el mismo origen mientras cierra y abre las pestañas.

## Persistencia local no es una copia de seguridad

IndexedDB puede borrarse, ser desalojada o no estar disponible. No hemos cerrado todo el navegador, simulado un crash ni probado recuperación en otro dispositivo. Tampoco hemos demostrado sincronización en vivo, permisos, cuotas o la descarga de la aplicación cuando el servidor está ausente.

Para colaborar entre equipos hace falta además un mecanismo de comunicación y autorización. Para recuperar datos tras perder el dispositivo hace falta una estrategia de almacenamiento y backup fuera de él. Un CRDT ayuda a combinar operaciones; no decide por sí solo quién puede verlas ni dónde deben conservarse.

## Referencias

- [Yjs: edición offline con y-indexeddb](https://docs.yjs.dev/getting-started/allowing-offline-editing).
- [y-indexeddb: proveedor de IndexedDB](https://github.com/yjs/y-indexeddb).
- [MDN: uso de IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB).
