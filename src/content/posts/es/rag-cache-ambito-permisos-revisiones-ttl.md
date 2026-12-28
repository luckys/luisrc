---
id: "RAG-CACHE"
title: "Caché en un RAG: cuándo un resultado sigue siendo reutilizable"
published: "2026-11-06T13:00:00Z"
locale: "es"
translationKey: "rag-retrieval-cache-scope"
slug: "rag-cache-ambito-permisos-revisiones-ttl"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-MULTISTEP"]
description: "Claves de caché por identidad, permisos, revisiones y configuración. Probamos hits, revocaciones, ACL, errores no cacheados y caducidad real sobre búsquedas de PostgreSQL."
author: "Luis Ramírez Calle"
series: "Arquitecturas RAG: permisos, contexto y operación"
tags: ["rag", "cache", "authorization", "postgresql"]
---

Dos organizaciones hacen la misma búsqueda sobre el TTL de su caché. Alpha tiene un documento que dice 300 segundos y Beta, otro que dice 60. Guardar el resultado bajo una clave que contiene solo la consulta puede hacer que la segunda organización reciba el documento de la primera.

Una **caché** permite reutilizar trabajo ya realizado. Para hacerlo correctamente necesitamos decidir qué entradas representan el mismo trabajo y durante cuánto tiempo su resultado sigue siendo válido. En un RAG, esa decisión incluye el ámbito de acceso y las revisiones de las fuentes, además del texto de la consulta.

Después del [workflow de recuperación en varios pasos](/posts/rag-multi-step-retrieval-referencias-presupuestos), vamos a añadir una caché pequeña de resultados de búsqueda. Ejecutaremos 22 solicitudes con cambios reales de permisos y caducidad, sin guardar respuestas de un LLM.

## Qué trabajo estamos reutilizando

Este laboratorio guarda las filas que devuelve una búsqueda autorizada de PostgreSQL. Un **hit** evita repetir esa lectura de fuentes. La solicitud sigue cargando el principal y el estado confiable de acceso desde la base de datos.

Es una caché de **retrieval**. Una caché de embeddings tendría otras entradas: texto preparado, versión del encoder y configuración de representación, por ejemplo. Una caché de respuestas necesitaría tener en cuenta también instrucciones, modelo, evidencia, historial y el contrato de la salida que pretende reutilizar.

No implementamos esas dos alternativas aquí. La unidad elegida es concreta: consulta, configuración de búsqueda, ámbito y revisiones producen una lista de documentos.

Tampoco usamos **semantic caching**. Dos preguntas parecidas pueden exigir información distinta, y su semejanza no demuestra que compartan permisos. En el ensayo, la consulta forma parte de la clave como string exacto. Normalizarla para aumentar hits sería otra decisión que habría que comprobar.

## La clave identifica las condiciones del resultado

La clave del laboratorio es una tupla serializada con JSON. Así conservamos la separación entre campos sin depender de concatenaciones ambiguas con un delimitador que también pudiera aparecer en un valor.

El [código que construye la clave](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/retrieval-cache.mjs) incluye:

```javascript
return JSON.stringify([
  'retrieval-cache-v1', principal.role, principal.tenant, principal.maxLevel,
  principal.authorizationRevision, state.accessRevision, state.indexRevision,
  configuration.analyzer, configuration.rankNormalization, configuration.k, query,
]);
```

Cada campo tiene un motivo. La identidad y el tenant impiden compartir por accidente resultados entre sujetos o ámbitos distintos. El nivel y la revisión del principal distinguen estados de autorización. La revisión global de acceso cambia cuando se modifica la **ACL** (**access control list**) de un documento: las reglas que determinan quién puede leerlo.

La revisión del índice identifica el corpus y el esquema fijados para este ensayo. El analyzer, la normalización del ranking y `k` completan la configuración de búsqueda. Una lista calculada con `k = 1` no ocupa la misma entrada que otra calculada con `k = 3`.

El prefijo `retrieval-cache-v1` da nombre al contrato de la clave. Cambiar el significado de sus dimensiones necesita una migración o namespace distinto. Renombrarlo sin cambiar el código que interpreta los campos no resolvería una invalidación incorrecta.

## Los campos de autorización tienen una procedencia confiable

El cliente no decide su revisión de permisos enviando un número en JSON. Dentro de una transacción **REPEATABLE READ READ ONLY**, la solicitud carga su principal y una fila administrativa de `cache_state`.

Esa fila contiene la revisión de acceso y del índice. Los roles de aplicación tienen permiso de lectura sobre ella; no de escritura. La función de clave rechaza un principal ausente o una revisión inválida en vez de utilizar un ámbito implícito compartido.

Así, un hit evita la consulta de documentos, pero no la comprobación del estado vigente para la solicitud. Es una decisión de coste y consistencia: hemos conservado lecturas de control para poder distinguir las condiciones bajo las que se reutiliza el resultado.

Usamos el mismo tipo de snapshot que en [las conversaciones](/posts/rag-conversaciones-historial-referencias-permisos). Los cambios del ensayo se confirman antes de iniciar la siguiente solicitud. Esto no demuestra revocación instantánea dentro de una transacción que ya mantenga una visión anterior.

<img src="/assets/visuals/rag-architecture/RAG-CACHE.svg" alt="La solicitud carga principal y revisiones confiables, construye la clave y consulta la caché; un miss lee bajo RLS y solo guarda resultados correctos. Los cambios de acceso actualizan la revisión que usará la siguiente solicitud." width="360" height="800" loading="lazy" style="width:100%;height:auto" />

## Retirar un permiso debe cambiar la reutilización antes del TTL

Primero, `alpha_manager` busca la ficha de rotación y la siguiente solicitud obtiene un hit. Después se reduce su nivel efectivo a cero y se incrementa su revisión de autorización de uno a dos.

La nueva solicitud no alcanza la entrada anterior: tiene otra clave. Hace una búsqueda bajo **RLS** y obtiene cero filas. La repetición inmediata de esa solicitud sí es un hit, pero de la lista vacía autorizada bajo la revisión dos.

Más tarde restituimos el nivel e incrementamos la revisión a tres. Esa nueva condición también produce un miss y recupera la ficha. No reutilizamos sin comprobar ni el resultado restringido de la revisión uno ni el vacío de la revisión dos.

Las entradas viejas no se borran por cambiar de clave. Quedan lógicamente fuera del recorrido nuevo y la política de memoria decidirá cuándo se eliminan. Eso es distinto de prometer que el contenido desapareció de todas las copias, logs o procesos.

El TTL puede seguir vigente cuando se retira un permiso. Esperar a que caduque dejaría un intervalo en el que se reutilizaría un resultado bajo condiciones antiguas. La revisión evita esa dependencia del tiempo en este contrato.

## Una ACL del documento puede cambiar sin cambiar al usuario

El principal no es la única parte mutable. En otro control, la ficha de caché de Alpha pasa de nivel cero a nivel uno. Los lectores conservan su identidad y nivel, pero ese documento deja de ser elegible para ellos.

La conexión administrativa actualiza la ACL y aumenta la revisión global de acceso en la misma transacción. Una solicitud posterior de `alpha_reader` utiliza la nueva revisión, encuentra un miss y recibe cero documentos. El gestor sí puede recuperar esa ficha con su nivel uno.

Esta relación entre escritura e invalidación es parte del diseño. El ensayo ejecuta el cambio coordinado mediante su script; no instala un trigger que impida a cualquier administrador modificar una ACL sin incrementar la revisión. Una implementación que permitiese ese segundo camino rompería la garantía de reutilización de este ejemplo.

La [documentación de RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html) describe el control aplicado a las lecturas de PostgreSQL. Una copia guardada en memoria no se convierte en una nueva lectura de la tabla. La aplicación necesita conservar la relación entre esa copia y la política con la que la obtuvo.

## Invalidar con una revisión global tiene un coste observable

El cambio de ACL de Alpha también provoca un miss posterior para Beta. Sus documentos no han cambiado, pero la clave incluye la misma revisión global de acceso.

Es una política conservadora y sencilla de seguir. A cambio, invalida más trabajo del estrictamente necesario. Podríamos mantener revisiones por tenant, colección u otro ámbito, siempre que cada cambio afectase a las revisiones correctas y la solicitud pudiera cargarlas de forma confiable.

No elegimos una revisión más fina para aparentar más hits en este ensayo. Conservamos el miss de Beta como parte del comportamiento de la alternativa global. Con una carga representativa podríamos comparar el ahorro de reutilización con el coste de mantener revisiones más específicas.

## Un resultado vacío correcto y un error son estados distintos

Una búsqueda autorizada puede terminar correctamente sin documentos. La caché guarda esa lista vacía y la reutiliza bajo la misma clave. Esto evita confundir `[]` con «no hay entrada».

Un error al leer la fuente no produce una lista vacía correcta. Para comprobarlo ejecutamos dos intentos con un error SQL deliberado, `SELECT 1/0`, dentro del cargador. PostgreSQL devuelve `22012` en ambos.

Los dos intentos encuentran miss y realizan una operación de fuentes. No se guarda el error como si fuera una respuesta válida ni se inserta un vacío tras el fallo. La transacción de cada intento se revierte.

Cachear fallos brevemente puede ser una política útil en otros sistemas, pero requiere un contrato separado: qué fallos admite, cuánto dura y cómo se distingue un fallo de una ausencia de datos. No es lo que hace esta implementación.

## El TTL se observa con un reloj del proceso

El **TTL** (**time to live**) es el tiempo durante el que una entrada puede reutilizarse desde que se guarda. Al cumplirse ese plazo, esta implementación exige volver a cargarla. Ese límite temporal no demuestra que la fuente o sus permisos se mantengan iguales mientras tanto.

La caché del laboratorio utiliza un TTL de **tres segundos** y mide sus instantes con `performance.now()`. La [documentación de Node.js](https://nodejs.org/docs/latest-v24.x/api/perf_hooks.html#performancenow) describe ese reloj relativo al proceso. Sus números no son fechas de calendario ni se pueden comparar directamente entre procesos distintos.

Después de guardar un resultado de Beta bajo la revisión vigente, esperamos algo más de tres segundos y repetimos la solicitud. La captura registra `expired`, vuelve a leer la fuente y renueva la entrada. La siguiente repetición es un hit.

Los tests unitarios también usan un reloj controlado para comprobar el límite exacto de caducidad sin esperar. Son controles distintos: el reloj simulado prueba la condición y el ensayo de PostgreSQL conserva una caducidad con espera real. Esa espera no es una medición de la latencia de búsqueda.

El corpus contiene textos que mencionan TTL de 300 y 60 segundos. Son hechos sintéticos de los documentos. No configuran el TTL de tres segundos de esta caché de retrieval.

## Qué muestran las 22 solicitudes y qué falta medir

<img src="/assets/interactive/rag-architecture/cache-lookups.svg" alt="En 22 lookups se observaron ocho hits, trece misses y una entrada caducada; los dos errores SQL están incluidos entre los misses." width="360" height="440" loading="lazy" style="width:100%;height:auto" />

Hubo ocho hits, trece misses y una caducidad. Se ejecutaron catorce operaciones de fuentes, incluidas las dos fallidas. Las lecturas de principal, estado e identidad no forman parte de ese contador.

La carga es pequeña, secuencial y escrita antes del ensayo. Sus conteos no predicen el hit ratio de un producto. Tampoco prueban comportamiento distribuido, concurrencia o protección frente a una **cache stampede**, cuando varias solicitudes intentan recalcular a la vez una entrada ausente.

### Dos misses simultáneos pueden iniciar dos lecturas

La caché solo guarda una entrada cuando termina `load()`. Si dos solicitudes consultan la misma clave mientras la primera carga sigue pendiente, ambas observan un miss y cada una inicia su propia carga. Cuando terminan, una solicitud posterior puede obtener un hit.

El [control unitario](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/cache-concurrency.mjs) mantiene ambas cargas en espera hasta comprobar que se han iniciado dos. Después las libera y observa el hit posterior. No conecta con PostgreSQL ni mide cuántas solicitudes concurrentes soportaría el sistema.

Una posible mejora es agrupar solicitudes pendientes por la **misma clave completa** y compartir el resultado de una sola carga. Esa política necesita definir qué ocurre ante errores, cancelaciones y cambios de revisión, además de conservar el aislamiento entre ámbitos de autorización. La [Amazon Builders’ Library](https://aws.amazon.com/builders-library/caching-challenges-and-strategies/) describe la agrupación de solicitudes como una opción ante el efecto de manada. No está implementada ni evaluada en esta caché didáctica.

El almacén en memoria tiene un máximo de 128 entradas y expulsa por orden de inserción, **FIFO**. Un hit no cambia ese orden; no es **LRU**. La expulsión se comprueba unitariamente y la carga nativa no llega a ese límite. Una cuota de entradas tampoco equivale a una cuota de bytes.

## Compara dos solicitudes que parecen iguales

Selecciona «Hit del gestor» y después «Permiso retirado». Compara las revisiones, el nivel y las consultas de fuentes. Haz lo mismo con «ACL del documento modificada» y con «Revisión global invalida Beta».

<iframe src="/assets/interactive/rag-architecture/cache.html" title="Solicitudes guardadas con claves de caché, cambios de permisos, ACL, errores y TTL" width="100%" height="1650" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El visor utiliza datos sintéticos públicos y no ejecuta consultas nuevas. Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git` y ejecutar `node packages/rag-architecture/verify-cache.mjs` para comprobar la [captura](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/results/cache.json) y sus tiempos guardados. Las pruebas se ejecutan con `pnpm --filter @luisrc-examples/rag-architecture test`.

Como ejercicio, sustituye en una copia versionada la revisión global de acceso por revisiones por tenant. Define la transacción que modifica una ACL y añade pruebas para documentos que cambien de tenant. Después comprueba que aumentar el hit ratio no permite volver a usar una entrada bajo un ámbito incorrecto.

La siguiente entrega explica [cómo construir, validar y activar una generación nueva del índice](/posts/rag-actualizar-indice-validar-activar-versiones), manteniendo coherentes las solicitudes y reautorizando las citas antiguas.
