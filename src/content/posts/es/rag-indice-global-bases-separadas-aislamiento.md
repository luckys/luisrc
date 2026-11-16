---
id: "RAG-ISOLATION"
title: "RAG multi-tenant: índice global o bases separadas, qué aislamiento ofrece cada opción"
published: "2026-11-06T10:00:00Z"
locale: "es"
translationKey: "rag-index-isolation"
slug: "rag-indice-global-bases-separadas-aislamiento"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-TENANTS"]
description: "Comparamos una tabla global con RLS frente a bases de datos e índices físicos separados en PostgreSQL. Qué comparten, qué controles cambian y qué demuestra realmente el ensayo."
author: "Luis Ramírez Calle"
series: "Arquitecturas RAG: permisos, contexto y operación"
tags: ["rag", "architecture", "postgresql", "multitenancy"]
---

Separar los documentos de cada organización parece una decisión sencilla hasta que alguien pregunta qué significa «separar». Dos colecciones pueden seguir compartiendo credenciales. Dos bases pueden tener archivos distintos y competir por la misma memoria. Dos servidores pueden depender del mismo administrador y de la misma clave de cifrado.

Para decidir entre un **índice global filtrado** y almacenamiento separado necesitamos nombrar la frontera que queremos conseguir. Después podremos comprobar si la implementación la aplica y qué recursos siguen compartidos.

En [el artículo sobre permisos](/posts/rag-multi-tenant-permisos-row-level-security) verificamos la elegibilidad de cada documento. Ahora mantendremos esa política y cambiaremos la distribución física: una base con ambos tenants frente a una base propia para cada uno.

## La primera alternativa comparte tabla e índice

`rag_global` contiene los doce documentos del corpus. Cada fila conserva su tenant y su nivel de acceso. Hay una tabla `documents`, un índice **GIN** sobre sus términos y otro índice para el ámbito.

Los cuatro roles pueden conectarse a esta base. **RLS** limita las filas que cada conexión puede consultar. El rol de Alpha no recibe filas de Beta, aunque ambas estén almacenadas en la misma tabla.

Esto concentra objetos que hay que crear, migrar y observar. Un cambio de esquema puede aplicarse a una tabla común. También concentra la dependencia de una política correcta: si abrimos una ruta con privilegios que la eviten, el almacenamiento contiene datos de ambas organizaciones.

Un índice compartido no obliga a filtrar en el navegador o después de entregar texto al modelo. En este laboratorio, la base aplica la elegibilidad a la lectura. La posición y autoridad del control importan más que el nombre «índice global».

## La segunda alternativa tiene tablas e índices físicos distintos

`rag_alpha` contiene los seis documentos de Alpha y `rag_beta`, los seis de Beta. Cada base crea su propia tabla y sus propios índices. La conexión de un rol de Alpha solo tiene permiso para entrar en `rag_alpha`, además de la base compartida usada para comparar.

El [capturador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/capture-isolation.mjs) revoca primero el acceso concedido por defecto a `PUBLIC` y concede las conexiones necesarias de forma explícita. No basta con crear una base y asumir que nadie más puede entrar.

También mantiene RLS dentro de cada base. Los lectores y gestores de Alpha pertenecen al mismo tenant, pero no tienen el mismo acceso. Separar por organización no sustituye los permisos internos.

<img src="/assets/visuals/rag-architecture/RAG-ISOLATION.svg" alt="Comparación entre una base con tabla e índice compartidos y dos bases con tablas e índices separados; ambas alternativas comparten el servidor PostgreSQL y su administración." width="360" height="730" loading="lazy" style="width:100%;height:auto" />

PostgreSQL permite varias bases dentro de un mismo cluster. Sus conexiones y objetos se distinguen, aunque comparten elementos y operación del servidor. La [documentación sobre bases de datos](https://www.postgresql.org/docs/17/manage-ag-overview.html) explica esa frontera, incluido el WAL compartido.

En este ensayo, «aislamiento físico» significa **tablas e índices con archivos distintos en bases diferentes**. No significa procesos, máquinas, discos, copias de seguridad o claves independientes.

## Cómo comprobamos que la separación no era solo un router

Una función que elige el nombre `rag_alpha` no demuestra que los datos estén separados. Para comprobarlo, el ensayo registra tres cosas por base: los IDs realmente cargados, los objetos creados y sus rutas relativas en el almacenamiento de PostgreSQL.

La captura de `pg_relation_filepath` muestra archivos distintos para las tablas y para los GIN de las tres bases. También registra propietario, tamaño y si la tabla tiene RLS activado y forzado. No se trata de tres alias apuntando al mismo objeto.

Después abrimos conexiones con las cuatro identidades de aplicación. Se ejecutan búsquedas, lecturas directas y controles de privilegios. En la alternativa separada, un rol de Alpha intenta además abrir una conexión a `rag_beta`, y viceversa. Los cuatro intentos producen el error de permisos `42501`.

La distinción es útil: en la base compartida la conexión puede entrar, pero la política impide leer filas ajenas. En la alternativa separada existe una barrera adicional en la conexión a la base. Ambas siguen necesitando credenciales y routing correctos en el backend.

## La comparación mantiene corpus, consultas y ranking

Las dos alternativas reciben la misma información de cada tenant. Conservamos el mismo esquema de documentos, analizador `simple`, función `ts_rank`, límite tres y desempate por ID.

Se ejecutan 28 casos por alternativa. En cada una hay 19 con gold autorizado no vacío y nueve con gold vacío. Las primeras recuperan todos sus IDs relevantes; las demás no devuelven filas. Los resultados y scores de cada pareja de solicitudes coinciden en esta captura.

Esa igualdad tiene una explicación concreta. `ts_rank` ordena estos documentos con información del documento y la consulta, con la misma configuración en ambas distribuciones. Las funciones de ranking incorporadas no usan estadísticas globales, como explica la [documentación de búsqueda textual](https://www.postgresql.org/docs/17/textsearch-controls.html#TEXTSEARCH-RANKING). No estamos recalculando una puntuación BM25 con frecuencias globales del corpus.

Si usáramos un ranking cuyas estadísticas dependieran de toda la colección, separar los documentos podría cambiar los scores. Con **ANN**, también podrían cambiar la estructura y exploración del índice. Mantener las mismas preguntas no garantiza mantener los mismos vecinos. Esas alternativas necesitarían una medición propia.

El ensayo verifica recuperación y acceso, no respuestas del modelo. No hay generación, historial, caché ni llamadas a herramientas en este primer bloque.

## Tener un índice no demuestra que la búsqueda lo utilice

El laboratorio crea los GIN de verdad y guarda planes mediante `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` con las identidades probadas. El corpus es diminuto: seis o doce filas no representan una carga de producción.

Un **sequential scan** puede ser una decisión razonable para tan pocas filas. Las políticas de acceso también forman parte del plan. No forzamos el uso de GIN para publicar una mejora que el plan normal no mostró.

En el visor puedes abrir el árbol completo del plan, con sus nodos y filas. Un GIN existente demuestra que construimos ese objeto; un nodo que utiliza ese GIN demostraría su uso en esa consulta. Son evidencias diferentes.

Por la misma razón, no comparamos latencias ni afirmamos que una distribución sea más rápida. Faltan volumen, concurrencia, calentamiento controlado, repeticiones y una carga representativa. Los tiempos internos de un único `EXPLAIN ANALYZE` no reemplazan ese benchmark.

## Qué cuenta el tamaño observado y qué deja fuera

El GIN compartido ocupa **24 KiB** en esta captura. Cada GIN separado ocupa también 24 KiB, por lo que la suma de los dos es **48 KiB**.

<img src="/assets/interactive/rag-architecture/index-storage.svg" alt="El GIN compartido ocupa 24 KiB; la suma de los dos GIN separados es 48 KiB. La medición solo incluye esos índices de este corpus pequeño." width="360" height="460" loading="lazy" style="width:100%;height:auto" />

No hemos duplicado cada documento entre tenants dentro de una alternativa. El aumento observado procede de mantener objetos independientes con su propia granularidad de almacenamiento. Es una medición pequeña en la que esa granularidad pesa mucho.

Los valores proceden de `pg_relation_size` de cada índice. No incluyen tablas, otros índices, WAL, memoria de conexiones, backups ni mantenimiento. No permiten concluir que una arquitectura cueste exactamente el doble o que mantenga esa proporción al crecer.

Sí muestran una decisión operativa que merece estimación: más bases y objetos implican más unidades que migrar, monitorizar y recuperar. Automatizar esas operaciones puede ser suficiente; ignorarlas al elegir la distribución no lo será.

## Elegir una frontera según el problema

| Necesidad | Decisión que merece evaluar |
| --- | --- |
| Muchos tenants pequeños con el mismo esquema | Compartir objetos puede reducir trabajo operativo; exige aplicar y auditar los permisos comunes |
| Ciclos de mantenimiento o configuración por organización | Bases o índices separados permiten gestionar unidades distintas, con más coordinación |
| Separar fallos de proceso y competencia por recursos | Bases en el mismo servidor no bastan para demostrar ese aislamiento |
| Cambiar permisos internos de usuarios | Ambas distribuciones necesitan autorización dentro del tenant |
| Recuperar o cifrar cada tenant de forma independiente | Hay que diseñar y verificar backups y claves; las rutas de los índices no lo resuelven |

Estas son preguntas de diseño, no recomendaciones derivadas de una prueba de doce documentos. Una aplicación puede incluso usar una distribución mixta, pero cada excepción añade casos de routing, migración y operación que habrá que probar.

Tampoco conviene prometer que separar bases elimina todos los canales de información entre tenants. Aquí no se probaron observación de tiempos, recursos compartidos, administradores comprometidos ni aislamiento del sistema operativo.

## Inspecciona la diferencia que sí se ejecutó

En el visor selecciona `alpha_reader` y alterna las distribuciones. La base compartida almacena doce documentos y permite ver cinco. La separada almacena seis y permite ver los mismos cinco. La consulta `retencion` devuelve el mismo documento de 30 días en ambas.

<iframe src="/assets/interactive/rag-architecture/explorer.html" title="Comparación de filas almacenadas, filas visibles, objetos físicos y planes entre distribuciones" width="100%" height="1450" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Abre después `foreign-database-connect` en la distribución separada. Ese control no existe en la compartida porque allí ambos tenants utilizan deliberadamente la misma base. Comparar controles distintos requiere explicar qué frontera pretende imponer cada uno.

Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git` y verificar la [captura completa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/results/isolation.json) con `pnpm --filter @luisrc-examples/rag-architecture verify`. Como ejercicio, redacta un requisito de recuperación independiente por tenant e identifica qué pruebas faltan en este laboratorio para demostrarlo. Comprueba especialmente las limitaciones del WAL compartido antes de dar por resuelto ese requisito con una base adicional.

La siguiente entrega aborda otra frontera: [cómo reabrir una conversación sin reutilizar un permiso retirado](/posts/rag-conversaciones-historial-referencias-permisos).
