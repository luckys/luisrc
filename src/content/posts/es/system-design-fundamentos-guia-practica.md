---
title: 'System Design: una guía práctica para entender cómo se diseñan los sistemas'
published: 2026-12-10
locale: es
translationKey: system-design-practical-foundations
slug: system-design-fundamentos-guia-practica
draft: true
description: 'Aprende una forma de abordar System Design con un acortador de enlaces: requisitos, capacidad, bases de datos, caché, colas, fallos y observabilidad.'
author: 'Luis Ramírez Calle'
tags: ['system-design', 'arquitectura', 'sistemas-distribuidos', 'escalabilidad', 'backend']
---

Te piden diseñar una aplicación como YouTube, WhatsApp o una tienda online. Es fácil empezar dibujando servidores, una caché y una cola. El problema es que, sin saber qué debe hacer el sistema ni qué ocurre cuando falla, ese dibujo todavía no explica por qué funcionaría.

La buena noticia es que muchos problemas de **System Design (diseño de sistemas)** comparten preguntas. ¿Dónde guardamos los datos? ¿Cuánto tráfico esperamos? ¿Qué pasa si una petición se repite? ¿Podemos devolver una respuesta ligeramente antigua? Las respuestas cambian según el producto, pero aprender a formular esas preguntas permite abordar problemas muy distintos.

Vamos a seguir una petición a través de un acortador de enlaces. Empezaremos con una versión pequeña y añadiremos componentes cuando aparezca una necesidad. Al terminar tendrás un mapa para leer arquitecturas y para comenzar tus propios diseños. No hace falta memorizar todos los productos de infraestructura: lo importante es entender qué problema resuelve cada pieza y qué complicaciones introduce.

## Qué es System Design y por dónde empezar

Diseñar un sistema consiste en decidir cómo colaboran sus partes para satisfacer unos requisitos. Incluye la aplicación, los datos, la red y la forma de operarlo. También incluye elegir qué **no** construir todavía.

Un diseño útil explica, como mínimo:

1. Qué acciones puede realizar una persona y cuáles quedan fuera.
2. Qué garantías necesita cada acción: rapidez, disponibilidad, privacidad o precisión de los datos.
3. Cómo viaja la información y dónde se conserva.
4. Qué ocurre cuando algo falla o se repite.
5. Cómo sabremos si el sistema cumple lo prometido.

En una entrevista, este proceso ayuda a organizar la conversación. En un proyecto real, las mismas preguntas sirven para contrastar suposiciones con datos y tomar decisiones con el equipo. La diferencia es que en producción también hay que construir, medir, desplegar y corregir el sistema.

## El problema: un acortador de enlaces

Queremos que una persona envíe una URL larga y reciba un enlace corto. Cuando otra visite ese enlace, la aplicación la redirigirá al destino. También queremos contar visitas, aunque el contador pueda actualizarse con un pequeño retraso.

Por ahora dejaremos fuera cuentas de usuario, enlaces editables y campañas publicitarias. Son decisiones de alcance para aprender, no limitaciones inevitables del producto.

Hay dos recorridos principales:

- **Crear:** recibir una URL, validar que es aceptable, generar un código único y guardar la relación.
- **Redirigir:** recibir el código, buscar su destino y responder con una redirección HTTP.

Para distinguir prioridades, supongamos que no queremos perder enlaces confirmados y que una visita no necesita esperar a que se actualicen las estadísticas. También fijaremos objetivos de velocidad y disponibilidad más adelante, después de definir cómo medirlos.

```text
Crear:       URL larga → guardar relación → devolver enlace corto
Redirigir:   código    → buscar destino   → redirigir
Estadística: visita    → registrar evento → actualizar contador
```

Ya hay una decisión importante: el enlace es necesario para redirigir; el contador no está en el camino crítico de esa respuesta. Eso nos permitirá tratar ambos datos de forma diferente.

## Dibujar primero el camino sencillo

La primera versión tiene tres piezas: el **browser (navegador)**, la **API (interfaz de programación)** y una **database (base de datos)** relacional. Elige «Crear enlace» o «Abrir enlace» y avanza para ver cómo viajan la petición y la respuesta. En ambos recorridos, el navegador habla con la API y la API consulta o modifica la base de datos.

<a href="/assets/visuals/system-design/camino-sencillo.svg"><img src="/assets/visuals/system-design/camino-sencillo.svg" alt="Dos carriles horizontales entre navegador, API y base de datos con restricción UNIQUE(code). Arriba, POST /links, INSERT, COMMIT y 201 Created; abajo, GET /r/sol7, SELECT por código y redirección 302." width="900" height="460" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el camino sencillo (SVG)](/assets/visuals/system-design/camino-sencillo.svg).

<iframe src="/assets/interactive/system-design/simple-path.html" title="Diagrama animado: crear y abrir un enlace corto" loading="lazy" width="100%" height="600" style="border:1px solid #3b4261;border-radius:14px;background:#141622;max-width:100%"></iframe>

[Abrir el diagrama en una pestaña](/assets/interactive/system-design/simple-path.html).

El servicio expone una operación de creación y otra de consulta. La base de datos guarda el código corto, la URL de destino y la fecha de creación. Un **unique constraint (restricción de unicidad)** sobre el código impide que dos enlaces confirmados usen el mismo identificador, incluso si dos peticiones intentan crear uno a la vez.

Esa restricción es una defensa en la base de datos. La aplicación también debe decidir cómo generar códigos y qué hacer si encuentra una colisión. No basta con comprobar «el código no existe» y después insertarlo: entre ambas acciones otra petición podría insertar el mismo código.

Para redirigir, la respuesta incluirá una URL de destino y un estado HTTP apropiado. Una redirección temporal, como `302`, puede ser más adecuada si queremos conservar flexibilidad; una permanente puede almacenarse durante más tiempo según el cliente y la configuración. La elección depende del contrato del producto, no solo del tamaño de la respuesta.

Esta versión tiene limitaciones: un solo servicio o una sola base de datos pueden convertirse en puntos de fallo. Aun así, es una base comprensible desde la que identificar qué mejorar. No necesitamos empezar con diez servicios independientes para poder crecer después.

### El contrato de la API y el modelo de datos

Los **functional requirements (requisitos funcionales)** describen lo que la aplicación hace. Los **non-functional requirements (requisitos no funcionales)** fijan condiciones como la latencia o la pérdida de datos tolerable. Aquí la creación y la redirección son funciones. Que un enlace confirmado siga disponible tras una caída es una garantía que tenemos que diseñar y verificar.

| Operación | Petición | Respuesta del ejemplo |
| --- | --- | --- |
| Crear | `POST /links` con `{"destination":"https://example.org/guia"}` | `201 Created` con el código y la URL corta, después del commit |
| Redirigir | `GET /r/sol7` | `302 Found` con el encabezado `Location` |
| Buscar un código inexistente | `GET /r/otro` | `404 Not Found` si la fuente autorizada confirma que no existe |

El **API contract (contrato de la API)** también describe qué hacer si se repite una creación. Puedes permitir que dos peticiones independientes creen códigos distintos para el mismo destino. La unicidad que estamos protegiendo es la del código corto, que la base de datos puede imponer con una clave primaria. Si se usa una clave de idempotencia, su registro necesita un ámbito, la huella de la petición y el resultado. Una misma clave con otro destino debe dar un conflicto según el contrato.

Separa los datos por su ciclo de vida. La tabla de enlaces es la **source of truth (fuente de verdad)** para redirigir. El contador diario es un **derived view (vista derivada)** de los eventos que decidimos conservar. Confundirlos haría depender la acción principal de un dato que el producto acepta ver con retraso.

## Estimar capacidad antes de elegir tecnología

Supongamos **un millón de peticiones al día**. Un día tiene 86.400 segundos, así que la media aproximada es:

```text
1.000.000 / 86.400 ≈ 11,57 peticiones por segundo
```

La media oculta los momentos de mayor tráfico. Si, como hipótesis inicial, esperamos un pico de cinco veces la media, debemos estudiar unas **57,87 peticiones por segundo** durante ese pico. El factor cinco es una suposición para hacer el ejercicio: en un servicio existente deberíamos obtenerlo de las mediciones.

Si el 90 % son lecturas, el pico tiene unas 52,08 lecturas y 5,79 escrituras por segundo. Si una caché responde al 80 % de esas lecturas, quedarían aproximadamente 10,42 lecturas por segundo que consultarían la base de datos, más las 5,79 escrituras. Este cálculo supone una consulta por lectura no resuelta y una operación por escritura. No incluye reintentos, invalidaciones ni varias consultas por petición.

La calculadora permite cambiar esas hipótesis:

<iframe src="/assets/interactive/system-design/index.html" title="Calculadora interactiva de tráfico y lecturas a la base de datos" loading="lazy" width="100%" height="840" style="border:1px solid #3b4261;border-radius:14px;background:#141622;max-width:100%"></iframe>

[Abrir la calculadora en otra pestaña](/assets/interactive/system-design/index.html).

El resultado es una **estimación**, no una prueba de carga. No dice cuántos servidores hacen falta ni predice la latencia. Para eso hay que medir el coste de las consultas, el tamaño de las respuestas, la distribución real de claves y el comportamiento bajo carga y fallo.

La misma forma de pensar sirve para almacenamiento. Si hipotéticamente creamos 100.000 enlaces diarios y calculamos 500 bytes por registro como punto de partida, el dato lógico sería de unos 50 MB al día. Índices, réplicas, copias de seguridad y formato de almacenamiento aumentan el espacio necesario: hay que medirlos por separado.

## De la dirección al servidor: DNS, TLS y balanceo

Cuando alguien abre un enlace, el navegador necesita localizar el servicio. **DNS (sistema de nombres de dominio)** traduce un nombre de dominio a la información necesaria para encontrarlo; esa resolución puede pasar por cachés y no ocurre necesariamente desde cero en cada petición.

Con **HTTPS (HTTP seguro)**, el navegador establece una conexión protegida mediante **TLS (seguridad de la capa de transporte)** y comprueba la identidad presentada por el servidor. Después envía la petición HTTP. Según el despliegue, TLS puede terminar en un componente de entrada o continuar hasta el servicio interno.

Si tenemos varias instancias, un **load balancer (balanceador de carga)** distribuye peticiones entre ellas y puede dejar de enviar tráfico a instancias que fallan sus comprobaciones. Esto ayuda a repartir trabajo y a retirar instancias no saludables, pero no garantiza por sí solo que la aplicación, la base de datos o toda la región sigan funcionando.

Un servicio **stateless (sin estado de sesión local)** es más sencillo de sustituir y escalar: cualquier instancia puede atender una petición porque no depende de una sesión guardada solo en su memoria. Esto no significa que el sistema carezca de estado; los enlaces y otros datos siguen viviendo en algún lugar.

<a href="/assets/visuals/system-design/arquitectura.svg"><img src="/assets/visuals/system-design/arquitectura.svg" alt="Arquitectura por zonas: entrada con DNS, TLS y balanceador; camino crítico síncrono con API stateless, caché y base de datos; camino asíncrono con outbox, cola de eventos, worker y contadores." width="960" height="580" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama (SVG)](/assets/visuals/system-design/arquitectura.svg).

El diagrama es una versión posible a medida que crecen las necesidades. Por claridad omite detalles como varias zonas de disponibilidad, permisos, límites de red y recuperación. La flecha hacia la cola no resuelve por sí sola cómo publicar un evento sin perderlo; volveremos a ello.

### Recorrer los mensajes paso a paso

Empieza con un acierto de caché y cambia a un fallo para ver cuándo se añade la consulta al primario. Después prueba una réplica retrasada, la pérdida de una respuesta y la reentrega de un evento. Cada paso identifica quién envía qué y qué componente puede confirmar el resultado. Los escenarios son modelos del ejemplo y omiten saltos de red que no intervienen en la decisión.


<iframe src="/assets/interactive/system-design/flow.html" title="Recorridos de caché, réplica, respuesta perdida y reentrega" loading="lazy" width="100%" height="730" style="border:1px solid #3b4261;border-radius:14px;background:#141622;max-width:100%"></iframe>

[Abrir el recurso en una pestaña](/assets/interactive/system-design/flow.html).

## Latencia y throughput no son lo mismo

**Latency (latencia)** es el tiempo que tarda una operación. **Throughput (rendimiento o caudal)** es la cantidad de trabajo completado por unidad de tiempo. Un sistema puede atender muchas peticiones por segundo y, aun así, hacer esperar demasiado a algunas de ellas.

La media de latencia tampoco cuenta toda la historia. Si 95 de cada 100 peticiones terminan por debajo de un umbral, hablamos del **p95 (percentil 95)**. El **p99 (percentil 99)** ayuda a observar la cola más lenta de la distribución. Hay que medir la distribución completa y el porcentaje de errores: calcular un promedio de los p99 de varios servidores no produce, en general, el p99 global. La [guía de monitorización de Google SRE](https://sre.google/workbook/monitoring/) explica por qué los percentiles aportan información que una media esconde.

Podríamos proponer: «el 99 % de las redirecciones válidas terminan en menos de 300 ms durante cuatro semanas». Es solo un ejemplo; antes de convertirlo en compromiso hay que definir desde dónde se mide, qué peticiones cuentan, cómo se tratan los errores y si ese objetivo es útil para las personas que usan el servicio.

<a href="/assets/visuals/system-design/latencia-percentiles.svg"><img src="/assets/visuals/system-design/latencia-percentiles.svg" alt="Curva asimétrica de latencia de 100 redirecciones mostrando p50 en 28 ms, media en 42 ms, p95 en 180 ms, SLO en 300 ms y p99 en 360 ms, junto a la diferencia entre latencia y throughput." width="960" height="440" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el gráfico de latencia y percentiles (SVG)](/assets/visuals/system-design/latencia-percentiles.svg).

## Bases de datos: modelar, indexar y escalar

Para nuestro caso, una tabla con `code` y `destination` puede ser suficiente. Un índice único sobre `code` ayuda a localizar el destino y a imponer la unicidad. Los índices ocupan espacio y también tienen coste al escribir; se eligen según las consultas que realmente necesitamos.

**Vertical scaling (escalado vertical)** significa dar más recursos a una máquina. Es una opción sencilla hasta que aparecen límites de tamaño, coste o disponibilidad. **Horizontal scaling (escalado horizontal)** significa añadir instancias y repartir trabajo o datos. Puede aumentar la capacidad, pero introduce coordinación, red y nuevas formas de fallo.



<a href="/assets/visuals/system-design/escalado-vertical.svg"><img src="/assets/visuals/system-design/escalado-vertical.svg" alt="Comparación entre un servidor de 2 vCPU y 4 GB de RAM y otro ampliado a 16 vCPU y 64 GB de RAM, con sus ventajas y límites." width="900" height="360" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama (SVG)](/assets/visuals/system-design/escalado-vertical.svg).


<a href="/assets/visuals/system-design/escalado-horizontal.svg"><img src="/assets/visuals/system-design/escalado-horizontal.svg" alt="Un balanceador distribuye solicitudes entre API #1 y API #2 saludables y retira API #3 cuando falla su comprobación." width="900" height="380" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama (SVG)](/assets/visuals/system-design/escalado-horizontal.svg).

Una **replica (réplica)** mantiene una copia de datos. Una réplica de lectura puede ayudar a repartir consultas, pero si se actualiza de forma asíncrona puede ir retrasada. Si acabamos de crear un enlace y la redirección consulta una réplica que aún no lo ha recibido, podría parecer que no existe. Podemos dirigir temporalmente esa lectura a la fuente de escritura o diseñar otra estrategia; la elección depende de la garantía que queremos ofrecer.



<a href="/assets/visuals/system-design/replicacion.svg"><img src="/assets/visuals/system-design/replicacion.svg" alt="La API envía escrituras al primario y lecturas a dos réplicas que reciben cambios mediante WAL asíncrono con posible lag." width="900" height="380" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama (SVG)](/assets/visuals/system-design/replicacion.svg).

**Sharding (particionado horizontal)** reparte datos entre varios nodos, por ejemplo según el código del enlace. Puede ayudar cuando una sola base de datos ya no cubre las necesidades, pero también complica las consultas entre particiones, los cambios de distribución y la gestión de claves muy populares. Es una respuesta a un límite medido, no un ingrediente obligatorio de cualquier arquitectura.



<a href="/assets/visuals/system-design/sharding.svg"><img src="/assets/visuals/system-design/sharding.svg" alt="Un router reparte claves por hash entre tres particiones y muestra cómo una clave viral sobrecarga el tercer shard." width="900" height="390" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama (SVG)](/assets/visuals/system-design/sharding.svg).

¿SQL o NoSQL? La pregunta útil es qué accesos, relaciones, garantías y operaciones necesita el producto. Para una relación código-destino con unicidad, una base relacional es un punto de partida razonable. Otros modelos pueden ser adecuados bajo otras cargas o restricciones. El nombre de la categoría, por sí solo, no decide la arquitectura.

### Consistencia y disponibilidad cuando se corta la comunicación

**Read-your-writes (lectura de tus propias escrituras)** significa que, después de confirmar un cambio, las lecturas relevantes de ese cliente pueden verlo. En el acortador, consultar el primario tras la creación o verificar allí un resultado ausente en la réplica son opciones posibles. Esa segunda opción añade carga al primario en cada ausencia verificada y depende de que siga accesible.

<a href="/assets/visuals/system-design/replica-retrasada.svg"><img src="/assets/visuals/system-design/replica-retrasada.svg" alt="Diagrama de secuencia: el primario confirma sol7, la replicación asíncrona va en camino, la réplica devuelve ausencia y la API verifica en el primario antes de responder 302." width="920" height="500" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama (SVG)](/assets/visuals/system-design/replica-retrasada.svg).

La **eventual consistency (consistencia eventual)** permite que distintas copias discrepen temporalmente y converjan bajo las condiciones del sistema cuando cesan los cambios. La **linearizability (linealizabilidad)** exige que una operación pueda ordenarse como si ocurriera en un instante, respetando el orden real de operaciones que no se solapan. Es una garantía más fuerte que la lectura de tus propias escrituras.

El **CAP theorem (teorema CAP)** pone un límite durante una **network partition (partición de red)**. Si dos lados dejan de comunicarse, no puedes garantizar a la vez que todos los nodos operativos respondan a todas las solicitudes y que esas respuestas mantengan una visión linealizable del dato compartido. En el ejemplo podrías permitir que una réplica sirva redirecciones antiguas dentro de un margen aceptado, mientras rechazas escrituras allí porque no puede confirmar su unicidad. La decisión se toma por operación y por garantía. [Formulación de Gilbert y Lynch](https://groups.csail.mit.edu/tds/papers/Gilbert/Brewer2.pdf).

**Replication (replicación)**, **failover (conmutación por fallo)** y **backups (copias de seguridad)** cubren problemas diferentes. La réplica puede seguir los cambios del primario, incluida una eliminación accidental. La conmutación determina quién asume las escrituras y cómo se evita tener dos primarios activos. Para recuperar un estado anterior necesitas copias o un registro recuperable y probar la restauración. Define **RPO (objetivo de punto de recuperación)**, cuánto dato podrías perder medido en tiempo, y **RTO (objetivo de tiempo de recuperación)**, cuánto puede tardar la recuperación. [Replicación y servidores de reserva en PostgreSQL](https://www.postgresql.org/docs/current/warm-standby.html).

## Caché y CDN: reducir trabajo a cambio de gestionar copias

Una **cache (caché)** guarda temporalmente una copia para responder sin repetir todo el trabajo. En nuestro ejemplo, podemos guardar `código → destino` para lecturas frecuentes:

1. La API busca el código en la caché.
2. Si lo encuentra, usa el valor disponible: **cache hit (acierto de caché)**.
3. Si no lo encuentra, consulta la base de datos y puede guardar el resultado: **cache miss (fallo de caché)**.

Este patrón se conoce como **cache-aside (caché gestionada por la aplicación)**. Mejora algunas lecturas, pero crea una pregunta nueva: ¿qué pasa si cambia o caduca el enlace y la copia sigue en caché? Un **TTL (tiempo de vida)**, la invalidación al escribir y las versiones son herramientas posibles, cada una con límites. Dos lecturas concurrentes también pueden volver a llenar la caché con datos antiguos si la coordinación es insuficiente. La [guía de cache-aside](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside) describe estos compromisos.

<a href="/assets/visuals/system-design/lectura-cache.svg"><img src="/assets/visuals/system-design/lectura-cache.svg" alt="Dos carriles de cache-aside: en un acierto la API responde 302 sin consultar al primario; en un fallo consulta el primario, guarda la copia con TTL y responde 302." width="920" height="500" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama (SVG)](/assets/visuals/system-design/lectura-cache.svg).

Si una clave popular caduca y llegan muchas peticiones al mismo tiempo, todas pueden intentar reconstruirla. Ese **cache stampede (avalancha de peticiones al caducar la caché)** desplaza el pico hacia la base de datos. Para una clave concreta puedes coordinar una sola recarga y dejar que los demás esperen hasta un plazo. Servir temporalmente una copia anterior es otra opción cuando el producto admite ese retraso. Mide los fallos de caché y la carga del primario también al arrancar con la caché vacía.

Una **CDN (red de distribución de contenido)** acerca copias de contenido a las personas usuarias. Resulta especialmente útil para archivos e imágenes que muchos clientes descargan. También puede almacenar determinadas respuestas si el contrato y las cabeceras lo permiten. No sustituye una política de privacidad, invalidación o autorización para contenido privado.

En nuestro acortador, antes de añadir una caché mediríamos si las lecturas repetidas sobrecargan la base de datos y cuánto tiempo puede tolerarse un destino desactualizado. Si el enlace se puede revocar, devolver una copia antigua podría tener consecuencias más serias que mostrar un contador atrasado.

## Colas: sacar trabajo del camino crítico sin hacerlo desaparecer

Supongamos que cada redirección debe actualizar estadísticas. Si esperamos una escritura de estadísticas antes de responder, añadimos esa dependencia a la latencia de cada visita. Podemos registrar un evento y dejar que un **worker (proceso consumidor)** actualice el contador después.

Una **message queue (cola de mensajes)** desacopla el ritmo de producción del de consumo durante un tiempo. No crea capacidad infinita: si llegan eventos de forma sostenida más rápido de lo que se procesan, la cola crece, aumenta el retraso y acabará alcanzando algún límite.

Hay que acordar qué ocurre si se pierde o duplica un evento. Muchas soluciones de mensajería pueden entregar un mensaje más de una vez; el consumidor debe tolerarlo cuando el contrato lo requiera. Si necesitamos que una escritura y su evento no se separen por un fallo entre ambas acciones, un **transactional outbox (buzón transaccional)** es una opción: guardar el cambio y el evento pendiente en la misma transacción local y publicar después. No convierte por sí solo la entrega en exactamente una vez: el consumidor también debe contemplar duplicados.

Para un contador aproximado quizá aceptemos perder alguna visita durante un fallo. Para una factura o un pedido, probablemente necesitemos garantías y recuperación diferentes. La decisión parte del dato y de sus consecuencias.

### La cola conserva trabajo pendiente

Con 150 eventos por segundo y capacidad para completar 100, se acumulan 50 por segundo mientras se mantengan ambas tasas. Si la cola empieza vacía, al cabo de un minuto quedan 3.000 pendientes. El **queue depth (profundidad de la cola)** muestra cuántos esperan. La **age of oldest message (edad del mensaje más antiguo)** ayuda a saber si las estadísticas siguen dentro del retraso admitido.

<iframe src="/assets/interactive/system-design/queue.html" title="Gráfica interactiva del crecimiento de una cola en 60 segundos" loading="lazy" width="100%" height="690" style="border:1px solid #3b4261;border-radius:14px;background:#141622;max-width:100%"></iframe>

[Abrir el recurso en una pestaña](/assets/interactive/system-design/queue.html).

Con **at-least-once delivery (entrega al menos una vez)** puede haber reentregas bajo las condiciones del sistema de mensajería. Imagina que el consumidor confirma el incremento en la base de datos, pero se pierde su **acknowledgement (confirmación de consumo)**. Cuando reciba otra vez el evento, puede usar su identificador para reconocerlo y omitir el incremento. En el ejemplo, la marca de procesado y el incremento se confirman juntos. Si se escribieran por separado, una caída entre ambos podría perder el incremento o duplicarlo.

<a href="/assets/visuals/system-design/entrega-duplicada.svg"><img src="/assets/visuals/system-design/entrega-duplicada.svg" alt="Diagrama de secuencia: el worker confirma V1 y el incremento, se pierde el ACK, la cola reentrega V1 y UNIQUE(event_id) evita volver a incrementar el contador." width="920" height="500" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama (SVG)](/assets/visuals/system-design/entrega-duplicada.svg).

Una **dead-letter queue (cola de mensajes fallidos)** puede apartar mensajes que agotan los intentos para revisarlos. Define quién los investiga y cuándo es seguro reprocesarlos. Si cada mensaje depende del anterior, también conviene decidir si el fallo bloquea la secuencia del recurso afectado.

## Timeouts, reintentos e idempotencia

Una dependencia puede tardar demasiado o dejar de responder. Un **timeout (tiempo límite)** evita esperar indefinidamente, pero no demuestra que la operación remota no haya sucedido. El servidor pudo confirmar la escritura y perder la respuesta de vuelta.

<a href="/assets/visuals/system-design/retardo-reintento.svg"><img src="/assets/visuals/system-design/retardo-reintento.svg" alt="Diagrama de secuencia: el cliente envía una creación con la clave K, el servicio confirma la escritura, la respuesta se pierde y el reintento con la misma clave K devuelve el enlace original." width="960" height="480" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama (SVG)](/assets/visuals/system-design/retardo-reintento.svg).

Un **retry (reintento)** puede ayudar ante un fallo temporal. También puede aumentar la carga de una dependencia ya saturada o repetir un efecto. Para la creación del enlace, una **idempotency key (clave de idempotencia)** puede identificar la misma intención: el servicio debe almacenarla, asociarla a la solicitud y devolver el resultado correspondiente en los reintentos según un contrato definido. Enviar una cabecera con una clave, sin implementar esas comprobaciones, no hace idempotente la operación.

Los reintentos necesitan un límite, un plazo total y, cuando corresponda, **backoff (espera creciente)** con **jitter (variación aleatoria)** para evitar que todos los clientes reintenten a la vez. Ante un fallo prolongado, un **circuit breaker (cortacircuitos)** puede dejar de enviar temporalmente peticiones a la dependencia y permitir comprobaciones posteriores de recuperación. No sustituye los timeouts ni arregla el servicio remoto. La [guía de AWS sobre timeouts y reintentos](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/) desarrolla estos riesgos.

Un **rate limit (límite de peticiones)** y la **backpressure (contrapresión)** ayudan a decidir qué hacer cuando la entrada supera la capacidad: esperar dentro de un límite, rechazar o reducir el trabajo. Una cola ilimitada solo aplaza el problema y puede hacer que las respuestas lleguen demasiado tarde.

## Seguridad y observabilidad forman parte del diseño

Un acortador público puede utilizarse para enviar a personas a sitios maliciosos. Necesitamos definir qué destinos se permiten, cómo se notifican y revocan enlaces y qué límites se aplican a la creación. Si el servicio visita las URLs para generar vistas previas, también debe proteger esa funcionalidad frente a peticiones a direcciones internas no autorizadas. Son requisitos distintos de la simple validación de que una cadena tiene forma de URL.

La **observability (observabilidad)** ayuda a comprender qué está ocurriendo mediante señales como:

- **Metrics (métricas):** volumen de peticiones, errores, latencias, aciertos de caché y edad de los mensajes pendientes.
- **Logs (registros):** eventos con contexto suficiente para investigar, sin copiar tokens ni datos sensibles por defecto.
- **Traces (trazas):** recorrido de una operación entre componentes, con tiempos y relaciones entre pasos cuando la propagación está configurada.

Un **SLI (indicador de nivel de servicio)** es una medida, como la proporción de redirecciones válidas que responden correctamente. Un **SLO (objetivo de nivel de servicio)** fija un objetivo sobre esa medida y una ventana temporal. Un **SLA (acuerdo de nivel de servicio)** es un compromiso formal con condiciones acordadas; no es sinónimo de SLO.

Si el objetivo de disponibilidad fuese del 99,9 % en una ventana de 30 días, el 0,1 % restante equivaldría aproximadamente a **43,2 minutos** de indisponibilidad permitida en esa ventana. Es una conversión de tiempo, no una predicción de incidentes ni una definición completa del SLI. En un SLO basado en peticiones importa cuántas fallan, no solo cuánto dura una interrupción.

<a href="/assets/visuals/system-design/observabilidad-slo.svg"><img src="/assets/visuals/system-design/observabilidad-slo.svg" alt="Una petición GET /r/sol7 genera métricas agregadas, logs sin datos sensibles y trazas por salto, junto a un SLO del 99,9 % en 30 días con 43,2 minutos de margen de error." width="960" height="430" loading="lazy" style="width:100%;height:auto" /></a>

[Ampliar el diagrama de observabilidad y SLO (SVG)](/assets/visuals/system-design/observabilidad-slo.svg).

### Probar el diseño antes de añadir más componentes

Una **load test (prueba de carga)** debería reproducir una mezcla representativa de lecturas y escrituras. Prueba también una clave mucho más popular que las demás, una caché fría y la caída de una instancia. Compara los percentiles, el porcentaje de errores y la saturación del recurso que sospechas que limita el sistema. Vigila cuándo se llenan el pool de conexiones o la cola, porque una CPU desocupada puede coexistir con peticiones esperando.

En un **progressive rollout (despliegue progresivo)** puedes exponer el cambio a una parte del tráfico y decidir si ampliar según esas señales. Para una migración de esquema, conserva compatibilidad entre la aplicación nueva y la anterior durante el despliegue. Volver a una versión del código resulta más difícil si esa versión ya no puede leer los datos escritos por la nueva. [Google SRE sobre fallos en cascada y sobrecarga](https://sre.google/sre-book/addressing-cascading-failures/).

## Las mismas preguntas, otros productos

El acortador nos ha permitido seguir un camino concreto. Al cambiar de producto, también cambian las decisiones:

| Producto | Pregunta que cambia el diseño | Consecuencia posible |
| --- | --- | --- |
| Chat | ¿Hay que mantener el orden y entregar mensajes cuando alguien vuelve a conectarse? | Conexiones persistentes, almacenamiento de mensajes y reglas de entrega pueden ser relevantes. |
| Tienda | ¿Dos compradores pueden reservar la última unidad? | La disponibilidad y la escritura necesitan coordinación; una caché no impone por sí sola esa invariante. |
| Vídeo | ¿Debemos procesar y distribuir archivos grandes en distintos formatos? | Almacenamiento de objetos, procesamiento asíncrono y CDN pueden reducir trabajo en el servicio principal. |
| Enlaces cortos | ¿Puede una redirección usar un destino ligeramente antiguo? | La respuesta determina la estrategia de caché, caducidad y revocación. |

Ninguna fila obliga a usar una tecnología concreta. Primero identificamos la necesidad, después una opción y finalmente su coste y su comportamiento ante fallos.

## Una guía para practicar con cualquier diseño

Cuando te planteen un problema, puedes recorrerlo en este orden:

1. **Aclara el alcance.** Describe dos o tres operaciones y pregunta qué queda fuera.
2. **Elige garantías.** Identifica qué datos no se pueden perder, qué puede llegar tarde y qué significa una respuesta correcta.
3. **Estima.** Calcula órdenes de magnitud para tráfico, picos y almacenamiento. Escribe las hipótesis.
4. **Dibuja el camino principal.** Empieza con cliente, servicio y almacenamiento; sigue una lectura y una escritura.
5. **Busca límites.** Examina consultas, datos populares, dependencia de una instancia y trabajo lento.
6. **Añade componentes con una razón.** Explica qué gana el sistema y qué problema nuevo introduce cada pieza.
7. **Sigue un fallo.** Elige un timeout, una caída o un duplicado y explica qué sabe cada parte y cómo se recupera.
8. **Define cómo medirlo.** Relaciona métricas, objetivos y pruebas con los requisitos iniciales.

Como ejercicio, diseña una lista de tareas compartida. Empieza por dos preguntas: ¿dos personas pueden editar la misma tarea a la vez?, ¿qué debe ver una persona justo después de guardar? Intenta responder antes de elegir una base de datos, una cola o una estrategia de caché.

Para seguir profundizando, puedes consultar los materiales que inspiraron esta guía: [System Design en 44 minutos, de Zachary Huang](https://www.youtube.com/watch?v=AhPWujejHCs) y [System Design Concepts Course, de freeCodeCamp](https://www.youtube.com/watch?v=F2FmTdLtb_4), además de las [prácticas de SRE de Google](https://sre.google/books/).
