---
id: P025-ENUM-ROLLOUT
title: 'Añadir un estado a una API puede romper dos despliegues distintos'
published: 2026-12-08T03:00:00Z
locale: es
translationKey: api-enum-client-server-rollout
slug: api-enum-clientes-servidores-despliegue
draft: true
status: draft
level: intermedio
prerequisites: [P025]
description: 'Compara compatibilidad de filtros y respuestas cuando clientes y servidores conocen distintas versiones de un enum.'
author: 'Luis Ramírez Calle'
series: 'Diseño de APIs y seguridad web: contratos, identidad y permisos'
tags: [api, compatibilidad, despliegue, contratos]
---

Un equipo añade `refunded` a los estados de un pedido. Los tests del servidor nuevo pasan, pero una aplicación antigua rechaza una respuesta que contiene ese valor. En otra región ocurre lo contrario: un cliente actualizado envía el nuevo filtro a una instancia antigua, que todavía no lo acepta.

Son dos direcciones diferentes. Cuando el cliente envía un filtro, importa lo que acepta el servidor al que llega. Cuando el servidor devuelve un estado, importa lo que el consumidor sabe interpretar. La palabra «aditivo» no describe por sí sola el comportamiento de ambas combinaciones.

## El contrato de entrada y el de salida evolucionan por separado

Nuestro ejemplo tiene dos valores iniciales, `pending` y `paid`. La versión nueva añade `refunded`. La petición es un **filtro de consulta**; no cambia el estado de ningún pedido. Las políticas del laboratorio son deliberadamente sencillas:

| Filtro enviado | Servidor antiguo | Servidor actualizado |
| --- | --- | --- |
| `pending` o `paid` | Acepta | Acepta |
| `refunded` | Rechaza | Acepta |

Un cliente antiguo sigue pudiendo enviar los valores originales al servidor nuevo. Sin embargo, un cliente nuevo que activa el filtro `refunded` antes de que todas las instancias acepten ese valor puede fallar de forma intermitente detrás de un balanceador. Un error observado solo en algunas peticiones puede depender de la instancia que las recibió.

La respuesta plantea otra pregunta:

| Estado recibido | Cliente antiguo estricto | Cliente antiguo con caso desconocido | Cliente actualizado |
| --- | --- | --- | --- |
| `pending` o `paid` | Reconoce | Reconoce | Reconoce |
| `refunded` | Rechaza | Conserva como desconocido | Reconoce |

El cliente cauteloso no convierte `refunded` en `paid`. Conserva el valor y lo clasifica como desconocido. Una interfaz podría mostrar «estado no reconocido» y evitar acciones que dependan de conocerlo. La política adecuada depende del producto: tolerar el mensaje no significa haber entendido el estado ni autorizar cualquier transición.

```text
PETICIÓN:  cliente nuevo ── filtro refunded ──→ servidor antiguo: rechaza
RESPUESTA: servidor nuevo ── estado refunded ─→ cliente antiguo estricto: rechaza
```

[Prueba la matriz interactiva](/assets/interactive/api-enum-despliegue/explorer.html). Cambia el valor, la versión del servidor y el comportamiento del cliente. El visor ejecuta un modelo local; no consulta una API ni mide un despliegue real.

## El orden de despliegue reduce un riesgo, no resuelve todos

Para permitir el nuevo filtro durante una actualización gradual, una estrategia es desplegar primero la aceptación en todos los servidores y mantener desactivado su uso por los clientes hasta comprobar esa cobertura. El modelo solo prueba que las dos funciones aceptan o rechazan valores; no incluye balanceador, configuración compartida ni telemetría que demuestre que una flota real se actualizó.

Para **emitir** el nuevo estado, actualizar servidores no basta. Hay que conocer qué clientes pueden recibirlo y qué hacen con estados desconocidos. Si algunos clientes antiguos rechazan cualquier valor nuevo, puede ser necesario mantener una representación compatible, limitar qué consumidores reciben el nuevo estado o planificar una versión y una migración. Cada opción necesita conservar el significado de negocio: sustituir un reembolso por «pagado» podría ocultar información importante.

Una activación gradual facilita detener la emisión si aparecen problemas, pero no cambia automáticamente los clientes ya instalados ni elimina valores nuevos que puedan haberse guardado en cachés, bases de datos o mensajes. Antes de desactivar una función hay que considerar qué harán las versiones anteriores al leer esos datos persistidos.

## La tolerancia debe ser observable y tener límites

En el laboratorio, el cliente tolerante distingue tres resultados: `known`, `unknown` y `rejected`. Un string desconocido produce `unknown` con su valor original; un tipo que no es string produce `rejected`. El código no decide si se puede cancelar, enviar o cobrar un pedido: esas acciones no están implementadas.

```js
interpretResponse('oldCautious', 'refunded')
// { kind: 'unknown', raw: 'refunded' }
```

Esta distinción ayuda a no esconder una incompatibilidad bajo un valor por defecto con significado diferente. También hace visible que un cliente tolerante puede seguir leyendo la respuesta pero no necesariamente completar su tarea. Si se registra el valor desconocido en producción, la política de datos y el formato de logs siguen necesitando revisión: el laboratorio no implementa registros.

La guía [AIP-180 de Google](https://google.aip.dev/180) advierte de que consumidores existentes pueden no gestionar bien nuevos valores de enum en respuestas. Es una guía con hipótesis propias, no una garantía universal para todos los formatos o clientes. En una API concreta hacen falta contratos y pruebas de los consumidores que realmente se soportan.

## Reproducir la matriz

[Descarga el laboratorio](/assets/laboratorios/api-enum-despliegue.zip) y ejecuta desde la raíz de la extracción con Node.js 22 o posterior:

```bash
node --test examples/api-enum-despliegue/model.test.mjs
```

Las pruebas comprueban las dos versiones de servidor, los tres tipos de cliente, el valor nuevo y el rechazo de tipos o versiones no previstos. El visor utiliza una copia idéntica del modelo, comprobada por una prueba del repositorio del blog. Son funciones puras sin transporte, SDK generado, serialización, enrutamiento ni datos persistidos; no certifican un despliegue distribuido.

Para ampliar el ejercicio, añade un consumidor que necesite tomar una acción según el estado. Define qué debe hacer ante `unknown` y escribe la prueba antes de permitir que procese `refunded`. Después contrasta las combinaciones con [los contract tests de la serie](/posts/evolucion-api-versiones-consumidores-contratos) y prepara la retirada mediante [un plan de migración](/posts/versionado-api-deprecacion-migracion-consumidores).

Referencia: [AIP-180, compatibilidad hacia atrás](https://google.aip.dev/180), consultada el 23 de diciembre de 2026.
