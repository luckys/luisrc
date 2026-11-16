---
id: "RAG-UPDATES"
title: "Actualizar un índice RAG: construir, validar y activar son decisiones distintas"
published: "2026-11-06T14:00:00Z"
locale: "es"
translationKey: "rag-index-generation-updates"
slug: "rag-actualizar-indice-validar-activar-versiones"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-CACHE"]
description: "Activamos una generación validada de PostgreSQL, rechazamos una incompleta y observamos solicitudes solapadas, caché por revisión y citas históricas con permisos vigentes."
author: "Luis Ramírez Calle"
series: "Arquitecturas RAG: permisos, contexto y operación"
tags: ["rag", "indexing", "postgresql", "consistency"]
---

La candidata tenía once documentos y la versión activa, doce. Si hubiéramos cambiado la referencia del buscador en ese momento, una ficha habría desaparecido de las búsquedas sin que nadie la hubiera eliminado de las fuentes.

Ocurrió de forma deliberada en el laboratorio: dejamos fuera una ficha para comprobar que **construir un índice** no equivale a **activarlo**. La candidata fue rechazada y la versión anterior siguió disponible. Después completamos la carga y comprobamos también qué veían las solicitudes abiertas durante el cambio.

Tras [ligar la caché al ámbito y sus revisiones](/posts/rag-cache-ambito-permisos-revisiones-ttl), necesitamos definir qué representa una revisión de índice y cuándo puede convertirse en la que atiende las búsquedas nuevas.

## Una generación candidata todavía no atiende las consultas nuevas

Llamamos **generación** a un conjunto de contenido preparado para la recuperación bajo una configuración concreta. En este ensayo existen dos tablas con sus índices GIN: `documents`, correspondiente a v1, y `documents_v2`, correspondiente a v2.

Una fila administrativa, `index_state`, indica qué generación deben elegir las solicitudes nuevas. Construir `documents_v2` no cambia esa fila. Podemos cargar datos, inspeccionarlos y rechazarlos mientras v1 sigue siendo la referencia activa.

Las dos generaciones contienen doce documentos sintéticos cuando están completas. En v2 cambiamos las dos fichas de caché: la de Alpha pasa de citar 300 segundos a 450 y la de Beta, de 60 a 75. Sus IDs y revisiones de contenido reflejan ese cambio. Las otras fichas conservan sus identidades de contenido.

La generación del índice y la revisión de un documento son datos relacionados, pero distintos. Una generación nueva puede contener documentos que no han cambiado. Una cita necesita identificar la fuente que utilizó; no debería interpretar «la versión activa de hoy» como si fuera automáticamente la fuente de ayer.

<img src="/assets/visuals/rag-architecture/RAG-UPDATES.svg" alt="Un manifest define el contenido esperado; se construye una candidata, se valida y se activa comprobando el puntero esperado. Las solicitudes fijan su generación y las citas históricas se autorizan con la ACL vigente." width="360" height="820" loading="lazy" style="width:100%;height:auto" />

## Comprobar doce filas no demuestra que sean las doce correctas

El publicador compara los IDs cargados con los esperados y calcula un **fingerprint** del contenido. Para hacerlo reproducible, ordena los documentos y serializa campos definidos: identidad, tenant, clave estable, revisión, nivel almacenado y texto.

Así detecta una candidata incompleta, otra con un documento inesperado y otra que tenga los IDs correctos pero un texto distinto. Las pruebas unitarias incluyen esos tres fallos. La captura de PostgreSQL ejecuta el primero: falta `beta-restoration-v1`.

El fingerprint comprueba una correspondencia con el manifest. No evalúa si las fuentes son verdaderas, si el ranking es relevante o si un modelo responderá bien. Si el contenido esperado contiene un error, coincidir con él no lo corrige.

En este protocolo el analyzer y el esquema de recuperación se mantienen fijos. El fingerprint representa los campos de contenido definidos. Un cambio de tokenización, encoder o esquema necesitaría identificar también su perfil; reutilizar un hash de contenido no demostraría que la representación sigue siendo la misma.

También necesitamos que la candidata no cambie entre la comprobación y la activación. Dentro de la transacción de publicación, el ensayo obtiene:

```sql
LOCK TABLE documents_v2 IN SHARE MODE
```

Este bloqueo impide escrituras concurrentes incompatibles mientras se valida y publica. Las lecturas pueden continuar. La [documentación de bloqueos de PostgreSQL](https://www.postgresql.org/docs/17/explicit-locking.html) describe los conflictos entre `SHARE`, las escrituras y las lecturas ordinarias.

La aplicación tiene permisos de lectura sobre las generaciones, no de escritura. El publicador probado mantiene estable su contenido después de activarlo. No instalamos un mecanismo que impida a un administrador modificarlo en cualquier momento posterior: esa es una limitación del laboratorio, no una propiedad que podamos dar por resuelta con el hash.

## Activar también exige comprobar la referencia que esperábamos sustituir

Una candidata puede ser correcta y, aun así, no deberíamos permitir que un proceso retrasado sustituya sin comprobar una publicación más reciente. La actualización de `index_state` incluye la revisión activa que el publicador esperaba encontrar.

Es una operación de **compare-and-swap**: cambia el puntero si todavía coincide con el estado esperado. Si la condición no actualiza ninguna fila, se rechaza la promoción y se revierte esa transacción.

El laboratorio ejecutó tres intentos:

1. La candidata de once documentos no coincide con el manifest y se rechaza. El puntero sigue en v1.
2. Se añade la ficha pendiente, se valida el conjunto completo y se confirma v2.
3. Otro intento sigue esperando la revisión activa de v1. Aunque la candidata esté completa, la condición actualiza cero filas y el puntero se mantiene en v2.

<img src="/assets/interactive/rag-architecture/updates-promotions.svg" alt="Las candidatas tenían once, doce y doce documentos en tres intentos; solo se confirmó el segundo. El tercero se rechazó porque esperaba una revisión activa anterior." width="360" height="440" loading="lazy" style="width:100%;height:auto" />

El tercer control es un intento redactado para ejercitar la condición, no una carrera aleatoria entre dos publicadores. El fallo observado es concreto: la revisión esperada ya no coincide y no se confirma otra promoción.

También se comprueba que un rol de aplicación no pueda ejecutar una actualización directa del puntero. PostgreSQL devuelve `42501`. La publicación es una operación administrativa del ensayo, no una capacidad concedida a quien consulta documentos.

## Una solicitud fija su generación al comenzar

En cada solicitud abrimos una transacción **REPEATABLE READ READ ONLY**, cargamos el principal y leemos `index_state`. Conservamos esa selección para las operaciones posteriores de la solicitud.

El nombre de tabla procede de un registro cerrado en el servidor:

```javascript
export function generationTable(generation) {
  if (generation === 'v1') return 'documents';
  if (generation === 'v2') return 'documents_v2';
  throw new Error('Unknown generation');
}
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/updates-core.mjs) utiliza ese registro tanto para buscar como para resolver citas. Los IDs, revisiones y consultas se pasan como parámetros SQL. Un string recibido del cliente no se convierte directamente en un identificador de tabla.

Fijar la generación evita releer el puntero entre operaciones y seleccionar accidentalmente fuentes de otra generación. Repeatable Read aporta además una visión coherente para las lecturas de principal, estado y ACL de esa solicitud. Son dos decisiones que se complementan; una tabla nueva no crea por sí sola un snapshot de aplicación.

## Qué vieron las dos solicitudes solapadas

Abrimos una solicitud de `alpha_reader` que lee el puntero de v1, pero todavía no busca la ficha. Después el publicador activa v2. Otra solicitud comienza, selecciona v2 y recupera su ficha de 450 segundos.

La primera solicitud sigue abierta. Vuelve a leer `index_state` y obtiene v1 con el mismo snapshot que había registrado. Después consulta la tabla de v1 y recibe el texto de 300 segundos. La segunda solicitud ya había terminado cuando finaliza la primera.

<img src="/assets/interactive/rag-architecture/updates-views.svg" alt="La búsqueda inicial de Alpha recupera la ficha de 300 segundos; la solicitud nueva tras activar v2 obtiene 450 y la que ya estaba abierta sigue obteniendo 300 de v1. Son valores del documento, no latencias." width="360" height="460" loading="lazy" style="width:100%;height:auto" />

La traza registra ese orden y los snapshots. Hay dos transacciones de solicitud con vidas solapadas, intercaladas de forma determinista mediante conexiones distintas. No es un benchmark de carga concurrente ni demuestra disponibilidad durante cualquier fallo.

La [documentación de aislamiento](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-REPEATABLE-READ) explica la visión estable de Repeatable Read. Aquí la aplicación también conserva la tabla elegida y mantiene el contenido anterior. Necesita esas piezas para seguir resolviendo la solicitud que seleccionó v1.

Si el producto exigiera que toda solicitud ya iniciada cambiase de versión al confirmar una publicación, necesitaríamos otro contrato. No podríamos describir estas lecturas de v1 como una implementación de ese requisito.

## La caché debe distinguir el contenido elegido por la solicitud

Reutilizamos la caché de la entrega anterior. Su clave incluye el fingerprint de la generación seleccionada, además del ámbito, la revisión de acceso y la configuración de búsqueda.

Por eso una consulta idéntica en v2 no reutiliza la ficha de v1. El ensayo prepara entradas de v1, activa v2 y observa misses con la nueva revisión. Las repeticiones posteriores bajo esa misma revisión sí producen hits.

El recorrido completo contiene once búsquedas: cuatro hits y siete lecturas de fuentes. El TTL de esta caché es de sesenta segundos y no se prueba su caducidad en este protocolo. Tampoco se atribuye a esos hits una mejora de latencia que no hayamos medido.

La revisión de índice cambia al publicar contenido. La revisión de acceso puede cambiar sin reconstruirlo. Mantenerlas separadas permite invalidar por un permiso retirado sin fingir que cambió el texto de todos los documentos.

## Una cita histórica conserva contenido, no autoridad antigua

Después de activar v2, una cita de v1 sigue identificando el documento de 300 segundos. Resolverla permite comprobar qué fuente se había utilizado. No convierte ese número histórico en la política actual que debería aportar una búsqueda nueva.

Pero conservar una fila antigua con su campo `access_level` también conservaría una copia de permisos. Si tratáramos ese campo como la autoridad vigente, podríamos seguir abriendo una fuente que se ha restringido después.

Para evitarlo, este protocolo separa **contenido versionado** de **ACL vigente**. La tabla `document_acl` identifica cada fuente por tenant y clave estable. Las políticas RLS de ambas generaciones consultan esa tabla y el principal actual. El nivel almacenado en la versión queda como metadata histórica, no como la decisión final de acceso.

El ensayo restringe la ficha de caché de Alpha a nivel de gestor e incrementa la revisión global de acceso en la misma transacción. Después, `alpha_reader` deja de poder resolver tanto la cita de v1 como la de v2. `alpha_manager` sigue resolviendo las dos.

La comprobación incluye nueve referencias: fuentes de ambas generaciones, una revisión incorrecta, un documento ajeno, una generación desconocida y controles posteriores al cambio de ACL. Cuatro se resuelven y cinco no entregan contenido. Las citas de este ensayo apuntan a documentos cortos completos; no añaden una nueva validación de offsets de fragmentos como la de [las citas versionadas](/posts/citas-rag-identidad-version-rango-fuente).

## Conservar generaciones requiere una política de retirada

Tenemos dos tablas e índices físicos distintos, con sus rutas registradas. Eso facilita mantener v1 mientras una solicitud o una cita todavía la necesitan. También conserva datos y objetos que habrá que mantener.

El experimento no elimina versiones, no ejecuta un rollback a v1 ni prueba backups o failover. Antes de retirar una generación habría que decidir cuánto tiempo deben funcionar sus citas y qué ocurre con solicitudes que ya la seleccionaron. Un archivo histórico separado sería otra alternativa, con sus propios permisos y resolvedor.

El cambio de ACL se prueba después de terminar las solicitudes solapadas. No demuestra retirada instantánea dentro de un snapshot que ya estuviese en marcha. El script es el camino administrativo comprobado; tampoco instala un trigger que obligue a cualquier escritura futura a actualizar la revisión de acceso.

Estas condiciones forman parte de la operación del sistema. Crear otra tabla y cambiar una etiqueta no las resuelve de forma automática.

## Recorre los eventos y comprueba qué cambió realmente

En **Secuencia**, avanza desde la candidata parcial hasta su rechazo y posterior activación. Compara después la solicitud nueva y la que estaba abierta. El gráfico muestra la referencia global reconstruida; cada búsqueda conserva por separado la generación de su snapshot.

<iframe src="/assets/interactive/rag-architecture/updates.html" title="Activaciones, solicitudes solapadas y citas históricas con la ACL vigente en PostgreSQL" width="100%" height="1800" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El visor reproduce datos sintéticos públicos y no ejecuta nuevas consultas. Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecutar `node packages/rag-architecture/verify-updates.mjs` para verificar la [captura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/results/updates.json). El verificador comprueba hashes, validaciones, orden de eventos, caché y citas sin volver a iniciar PostgreSQL. Las pruebas se ejecutan con `pnpm --filter @luisrc-examples/rag-architecture test`.

Como ejercicio, define una política para retirar v1 sin romper las citas que prometiste conservar. Identifica dónde guardarías su contenido y cómo aplicarías una restricción de acceso posterior. Prueba especialmente el caso en el que el archivo histórico conserva una copia antigua del nivel de acceso.

La siguiente entrega aborda [cómo decidir qué historial y evidencia entran en el contexto](/posts/context-design-rag-presupuesto-tokens-historial-evidencia), contando el chat completo antes de generar.
