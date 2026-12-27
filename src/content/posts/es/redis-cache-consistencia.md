---
id: DB-CACHE
title: 'Redis y caché: lecturas rápidas, datos antiguos y carreras de invalidación'
published: 2026-10-17T00:11:00Z
locale: es
translationKey: database-redis-cache-consistency
slug: redis-cache-consistencia
draft: true
status: draft
level: intermedio
prerequisites: [DB-CONCURRENCY, DB-INDEXES]
description: 'Entiende cache-aside, TTL, invalidación, stampede y hot keys. Reproduce una caché obsoleta incluso después de invalidarla y define qué hacer si Redis falla.'
author: 'Luis Ramírez Calle'
series: 'Fundamentos de bases de datos'
tags: ['redis', 'cache', 'consistencia', 'backend', 'concurrencia']
---

Actualizas un precio en PostgreSQL, borras su clave de Redis y das la operación por terminada. Una petición que había leído el precio anterior unos milisegundos antes lo vuelve a guardar en caché. La invalidación se ejecutó y, aun así, el siguiente cliente ve el dato antiguo.

Añadir caché introduce otra copia con su propio orden de operaciones y sus propios fallos. Puede reducir trabajo repetido, pero obliga a definir cuánto dato antiguo aceptas y cómo recuperas coherencia.

Partimos de [control de concurrencia](/posts/concurrencia-bloqueos-postgresql) e [índices](/posts/indices-postgresql-fundamentos). Vamos a comparar patrones, reproducir esa carrera y distinguir **TTL**, invalidación y garantía de lectura actual.

## Cache-aside pone la decisión en la aplicación

En **cache-aside**, la aplicación consulta Redis. Si encuentra la clave, devuelve el valor. Si hay un **cache miss**, consulta la fuente de verdad, guarda el resultado con una expiración y lo devuelve.

**Read-through** mueve esa carga a una capa de caché o biblioteca. **Write-through** hace que las escrituras pasen por una capa que actualiza la fuente y la caché según su contrato. **Write-behind** puede aceptar una escritura y persistirla después, lo que exige resolver pérdida, orden y recuperación.

Estos nombres no convierten dos sistemas en una transacción. Tampoco Redis, por sí solo, sabe consultar tu tabla PostgreSQL cuando falta una clave. Debes identificar quién carga, quién escribe y qué significa cada confirmación.

## Elige primero qué dato admite antigüedad

Una descripción de producto puede tolerar segundos de retraso. La decisión final de aceptar una reserva quizá necesite comprobar stock en la fuente de verdad. No todos los campos de un objeto tienen la misma tolerancia.

Empieza definiendo el dato cacheado, la clave y sus dimensiones. Si el valor cambia según tenant, idioma o permisos, la clave debe reflejar lo necesario. Omitir el tenant no produce solo un dato antiguo: puede mezclar información de clientes.

También necesitas decidir qué ocurre si Redis falla. **Fail open** hacia PostgreSQL puede mantener el servicio, pero aumentar su carga justo cuando llegan muchos misses. **Fail closed** puede ser apropiado para ciertos controles, pero no debería aparecer accidentalmente porque la biblioteca lanzó una excepción.

## Reproduce la carrera sin depender del azar

[Consulta el laboratorio en GitHub](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/database-fundamentals/README.md), entra en `database-fundamentals/` y ejecuta:

Archivo: terminal, preparación de PostgreSQL y Redis aislados.

```bash
docker compose up -d --wait
docker compose exec -T postgres psql -X -U lab -d series_lab -v ON_ERROR_STOP=1 -f /lab/sql/12-cache.sql
```

La tabla empieza con precio `1000`. Sigue este orden: A lee 1000 desde PostgreSQL, pero todavía no escribe Redis. B actualiza a 1200 y confirma. B elimina la clave. Finalmente A publica el 1000 que había leído.

<img src="/assets/visuals/database-series/cache.svg" alt="Un lector obtiene 1000 de PostgreSQL y se retrasa. Otro proceso confirma 1200 e invalida Redis. El lector termina después y repuebla Redis con 1000 durante 60 segundos." width="1107" height="833" loading="lazy" style="width:100%;height:auto" />

[Ampliar el recurso visual](/assets/visuals/database-series/cache.svg).

Archivo: terminal A, primer paso. Conserva el resultado antes de continuar.

```bash
docker compose exec -T postgres psql -X -U lab -d series_lab -c 'SELECT price_minor FROM db_cache.products WHERE id=1'
```

Archivo: terminal B, actualización confirmada e invalidación.

```bash
docker compose exec -T postgres psql -X -U lab -d series_lab -c 'UPDATE db_cache.products SET price_minor=1200 WHERE id=1'
docker compose exec -T redis redis-cli DEL db-series:product:1
```

Archivo: terminal A, publicación retrasada del resultado anterior.

```bash
docker compose exec -T redis redis-cli SET db-series:product:1 1000 EX 60
docker compose exec -T redis redis-cli GET db-series:product:1
docker compose exec -T redis redis-cli TTL db-series:product:1
```

Redis devuelve 1000 mientras PostgreSQL tiene 1200. `node --test tests/lab.test.mjs` comprueba exactamente esa secuencia sin sleeps. Es una prueba de un intercalado posible, no una medida de la frecuencia del problema.

## Observa la misma carrera desde una API

El [laboratorio de la API](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/database-fundamentals/tools/cache-api.mjs) expone un endpoint local para consultar y actualizar un precio. En la lectura usa este flujo simplificado:

```js
let price = await cacheGet()
let source = 'cache'

if (price === null) {
  price = await readProduct()
  await afterRead() // Barrera que controla el test; no es parte del patrón.
  await cacheSet(price)
  source = 'database'
}
```

La escritura actualiza PostgreSQL y, una vez confirmada, elimina la clave de Redis. La prueba inicia la API, hace peticiones HTTP y usa la barrera para detener una lectura justo después de consultar la base de datos:

| Paso | Operación | Resultado observado |
| --- | --- | --- |
| 1 | Dos `GET` iniciales | El primero obtiene 1000 de PostgreSQL y lo guarda; el segundo obtiene 1000 de Redis. |
| 2 | Se vacía la caché y comienza otro `GET` | El lector obtiene 1000 de PostgreSQL y espera antes de guardarlo. |
| 3 | Un `PUT` actualiza e invalida | PostgreSQL guarda 1200 y la API elimina la clave. |
| 4 | Se reanuda el lector | El lector guarda el 1000 antiguo; el siguiente `GET` lo recibe de Redis. |

La prueba también comprueba que PostgreSQL contiene 1200 y que la clave tiene TTL. Para ejecutarla desde `packages/database-fundamentals`, con los contenedores del apartado anterior en marcha:

```bash
node --test --test-name-pattern='API cache-aside' tests/lab.test.mjs
```

Es una secuencia provocada para estudiar una carrera posible, no una estimación de cuántas veces ocurrirá. La API y la barrera son material didáctico: no incluyen autenticación, límites de entrada, supervisión ni la gestión de fallos necesaria para producción. El resultado tampoco demuestra que otra estrategia de invalidación resuelva todos los problemas de coherencia.

## TTL limita la vida de una entrada, no la antigüedad absoluta del dato

**Time to live** establece cuándo expira esa entrada. `SET ... EX 60` escribe el valor y su expiración juntos. Separar `SET` y `EXPIRE` puede dejar una clave sin caducidad si el proceso cae entre ambos. [SET](https://redis.io/docs/latest/commands/set/), [EXPIRE](https://redis.io/docs/latest/commands/expire/).

Sin embargo, los 60 segundos empiezan cuando A escribe en Redis, no cuando leyó PostgreSQL. Un lector muy retrasado puede publicar datos ya antiguos con un TTL nuevo. Por eso «TTL de un minuto» no implica automáticamente «dato como máximo de hace un minuto».

Tampoco la expiración sustituye a la invalidación cuando el producto necesita reflejar una escritura antes. Ambos mecanismos atienden problemas distintos.

## En este cache-aside, invalidar después del commit evita una ventana, no todas

Invalidar antes del commit permite que otro lector recargue inmediatamente el valor anterior. Hacerlo después evita esa ventana concreta, pero no la carrera del diagrama ni una caída entre el commit y el `DEL`.

Si el requisito tolera antigüedad limitada, puedes aceptar y documentar el riesgo, con TTL y recuperación. Si necesita más, considera entradas versionadas y un protocolo que impida que un lector antiguo sustituya una versión nueva. Comparar y escribir debe ser atómico en Redis; un `GET` seguido de `SET` vuelve a introducir una carrera.

Pero una versión borrada sin memoria del último valor tampoco rechaza a un escritor antiguo. El protocolo completo necesita conservar la información suficiente y coordinar cómo se propagan las versiones. Un script Lua solo hace atómica su parte en Redis; **no crea una transacción distribuida con PostgreSQL**.

### Un experimento con una marca de versión

El [laboratorio de versiones](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/database-fundamentals/tests/cache-version-fence.test.mjs) añade una revisión entera al producto y conserva en un hash de Redis la versión más reciente conocida, incluso cuando elimina el precio cacheado. La prueba fuerza este orden:

| Paso | PostgreSQL | Marca y precio en Redis |
| --- | --- | --- |
| Un lector obtiene la versión antigua | Revisión 1, precio 1000 | Se guarda revisión 1, precio 1000. |
| Una escritura confirma y comunica la invalidación | Revisión 2, precio 1200 | La marca avanza a 2 y se elimina el precio. |
| El lector intenta guardar su resultado anterior | Revisión 2, precio 1200 | Redis rechaza el relleno con revisión 1. |
| Otro lector carga la revisión actual | Revisión 2, precio 1200 | Se guarda revisión 2, precio 1200. |

La comparación y la escritura de un relleno se ejecutan juntas en Redis mediante Lua:

```lua
local current = tonumber(redis.call('HGET', KEYS[1], 'version') or '0')
local incoming = tonumber(ARGV[1])
if incoming < current then return 0 end
redis.call('HSET', KEYS[1], 'version', incoming, 'price', ARGV[2])
return 1
```

Otra operación atómica avanza la marca y elimina el precio solo si recibe una versión mayor; una invalidación tardía de la versión 1 no borra el valor de la versión 2. El ejemplo presupone que cada revisión identifica un único valor, aumenta para cada cambio y cabe en el rango numérico seguro de la implementación. No usa TTL para esa marca: perderla por expiración, eviction o reinicio podría volver a permitir una escritura antigua.

La prueba también simula la pérdida de la marca eliminando el hash con `DEL`: una recarga atrasada con revisión 1 vuelve a aceptarse, aunque PostgreSQL conserva revisión 2 y precio 1200. Al volver a avanzar explícitamente la marca a 2 se elimina ese precio antiguo. Ese paso representa una acción de recuperación controlada por la prueba, no una recuperación automática del servicio. Se ejecutó el 27 de diciembre de 2026 con las imágenes locales fijadas por el laboratorio.

La eliminación deliberada demuestra qué pasa **si la marca ya no está**; no reproduce ni mide cuándo Redis expulsaría una clave, cómo persistiría los datos ni qué sucedería durante un reinicio real. Mientras la marca no se haya reconstruido correctamente, la barrera no puede rechazar esa recarga antigua.

Esta barrera resuelve **el intercalado que se ha probado**, no garantiza coherencia fuerte entre ambos sistemas. Existe una ventana después del commit en PostgreSQL y antes de avanzar la marca en Redis. Si el proceso cae ahí, la invalidación debe recuperarse mediante un mecanismo diseñado para ello; una lectura puede seguir viendo datos antiguos mientras tanto. Hay que decidir también cómo se conservan y reconstruyen las marcas, cómo se controla su crecimiento y qué ocurre ante fallos de Redis. La prueba no implementa esas piezas.

Para ejecutarla desde el repositorio de ejemplos, sin otras pruebas sobre `db_cache`:

```bash
cd packages/database-fundamentals
docker compose up -d --wait postgres redis
node --test tests/cache-version-fence.test.mjs
docker compose down
```

La prueba reinicia el esquema `db_cache` y usa una clave de Redis de laboratorio. No la ejecutes sobre datos que necesites conservar. La implementación es didáctica: antes de utilizar un protocolo similar hay que definir versionado, durabilidad, límites numéricos, recuperación y garantías de lectura acordes al producto.

Para operaciones que exigen estado actual, saltarse la caché y comprobar la fuente dentro de una transacción suele ser una alternativa más fácil de defender. No todas las lecturas necesitan pasar por Redis.

## Stampede y hot keys son problemas de carga, no solo de coherencia

Un **cache stampede** aparece cuando muchas peticiones encuentran la misma ausencia y cargan a la vez la fuente. Un **single-flight** agrupa cargas concurrentes dentro de un proceso. Con varias instancias necesitas estudiar el alcance de esa coordinación; un mutex local no protege a todas.

Añadir **jitter** al TTL evita que muchas claves expiren exactamente juntas, pero no evita por sí solo cien misses simultáneos de la misma clave. Otra alternativa es servir temporalmente el dato anterior mientras una petición lo renueva, si el producto acepta **stale-while-revalidate**.

Una **hot key** concentra tráfico en una sola clave. No desaparece por añadir nodos si esa clave sigue teniendo un único destino. Mide distribución de peticiones, tamaño de valores y carga de origen, además del **hit ratio**. Un hit ratio alto puede ocultar lecturas demasiado antiguas.

## Código del artículo

Consulta los [archivos y pruebas de este post](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/db-cache/README.md). Clona el repositorio y ejecuta los comandos del artículo desde este paquete:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/database-fundamentals
```

## Garantías y límites

Este laboratorio demuestra obsolescencia tras una invalidación exitosa y prueba una barrera de versión para un intercalado concreto. No implementa un protocolo de coherencia fuerte ni presenta un lock de Redis como garantía universal.

Una caché debe poder reconstruirse si esa es su función; no puede ser la única copia accidental de una escritura que creías persistida. Registra fallos de carga, latencia, misses, invalidaciones fallidas y antigüedad cuando puedas medirla.

## Ejercicio: decide qué hace el producto durante un fallo

Define una ficha para cachear el nombre de un producto y otra para aceptar una reserva: fuente de verdad, TTL, tolerancia a obsolescencia, fallo de Redis y forma de recuperación. Para el nombre puedes aceptar datos antiguos; para la reserva, justifica dónde se verifica la disponibilidad.

Acepta el ejercicio cuando la respuesta no sea «el TTL lo arregla». Para decidir si necesitas Redis u otro motor, sigue con [SQL, NoSQL y motores especializados](/posts/elegir-sql-nosql-motores-especializados).

## Referencias

Redis, documentación consultada el 17 de octubre de 2026: [SET con expiración](https://redis.io/docs/latest/commands/set/), [EXPIRE](https://redis.io/docs/latest/commands/expire/), [TTL](https://redis.io/docs/latest/commands/ttl/) y [EVAL y scripts](https://redis.io/docs/latest/commands/eval/). El comportamiento del experimento se verifica contra la imagen Redis fijada por digest en el laboratorio.
