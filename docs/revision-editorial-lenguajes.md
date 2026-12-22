# Revisión editorial: lenguajes y runtimes

Esta revisión aplica el criterio de la [serie 02](roadmap-editorial-ingenieria-paysafe-ia.md#criterio-editorial-vigente-para-lenguajes-y-runtimes). El blog se dirige a quien ya programa y quiere entender mecanismos, diagnosticar fallos y tomar decisiones. Los cursos de Learning Hard Yourself son el lugar para aprender y practicar los lenguajes. Un artículo puede explicar fundamentos brevemente cuando sean necesarios, con enlaces al curso y a fuentes primarias.

La profundidad por sí sola no prueba que exista una aportación nueva: los cursos también explican internals. Para cada propuesta hay que registrar la pregunta, la lección y el artículo relacionados, qué añade, la evidencia y sus límites. La documentación oficial puede contener el mecanismo; el valor del blog es conectarlo con un caso, una investigación o una decisión. La referencia [The Hard Parts of JavaScript](https://master.dev/courses/javascript-hard-parts-v3/) inspira la construcción de modelos mentales, sin copiar sus materiales.

## Alcance y estado de esta revisión

Se revisaron las fichas P013–P018, el inventario, títulos y secciones de los artículos de lenguajes, y el texto de los ejemplos más sospechosos de duplicación. Se contrastaron directamente las lecciones de streams de Node y de generadores de Python; para el resto se inspeccionó el temario y los archivos relacionados. Por ello, las decisiones siguientes son editoriales y provisionales: no sustituyen una lectura completa, comprobación de código ni revisión técnica. Los borradores siguen siendo borradores; no se han borrado ni publicado artículos.

Rutas de los cursos locales: `learning-hard-yourself-mooc/content/es/00.javascript-fundamentals`, `01.nodejs-fundamentals`, `02.typescript-fundamentals` y `03.python-fundamentals`. Los módulos más relevantes incluyen `05.stream-log-pipeline` y `11.worker-thread-pool` de Node; `12.lazy-log-stream`, `16.async-fetcher` y `17.concurrent-indexer` de Python; y el curso de tipos y declaraciones de TypeScript.

## Inventario y decisiones

Las rutas de la tabla son relativas a `src/content/posts/es/`. «Mantener» significa conservar la pregunta para revisión técnica, no que el artículo esté listo para publicar. «Replantear» no implica eliminarlo automáticamente.

| Archivo | Decisión | Motivo y comprobación pendiente |
| --- | --- | --- |
| `javascript-closures-memoria-retencion.md` | Ampliado; pendiente de revisión final | Se repitieron tres pruebas y una observación de heap con Node 22; la guía del curso explica closures pero no diagnostica esta retención. |
| `javascript-es-modules-importaciones-bindings.md` | Reorientado; pendiente de revisión final | Dos URL del mismo archivo crean estado y clases separados en Node, pero comparten una dependencia resuelta sin query. El curso ya cubre live bindings y caché de la misma URL. |
| `javascript-prototipos-clases-busqueda-propiedades.md` | Reorientado; pendiente de revisión final | Reproduce estado mutable heredado y contrasta asignación ordinaria con setter y propiedad no escribible; cuatro pruebas locales. |
| `javascript-valores-referencias-coercion.md` | Reorientado; pendiente de revisión final | Examina aislamiento entre suscriptores de snapshots anidados y compara tres contratos con pruebas; el curso ya enseña copias y congelación superficial. |
| `nodejs-promesas-microtasks-event-loop.md` | Mantener y revisar | Investiga retraso de callbacks; comprobar versión y relación con el curso y artículos existentes. |
| `nodejs-worker-threads-peticiones-cpu.md` | Ampliado; pendiente de revisión final | Tres repeticiones locales sobre respuesta HTTP; el curso cubre pools y transferencia. Se documentan orden fijo, duración y límites. |
| `nodejs-buffers-utf8-fragmentos-stream.md` | Reorientado; pendiente de revisión final | Compara sustitución y rechazo de UTF-8 inválido o incompleto y muestra efectos previos a un error; tres pruebas de pipeline. |
| `nodejs-streams-backpressure-pipeline.md` | Reorientado; pendiente de revisión final | Compara la cola observada al respetar o ignorar `drain` y explica por qué no mide memoria física; experimento propio con Node 22. |
| `node-event-loop-cpu-espera-asincrona.md` | Mantener y revisar | Compara CPU y tiempo de reloj; comprobar que complemente la entrega de workers sin duplicarla. |
| `asincronia-nodejs-carreras-concurrencia.md` | Mantener y revisar | Una carrera reproducible conecta asincronía con una garantía de aplicación. |
| `python-iteradores-generadores-listas-memoria.md` | Reorientado; pendiente de revisión final | Investiga retención con weakref y controles en CPython 3.12.3, incluido close y otra referencia. El curso cubre el protocolo y la pereza. |
| `python-with-generadores-cerrar-archivos.md` | Ampliado; pendiente de revisión final | Comprueba archivos reales, break, close con alias, agotamiento y fallo; el curso cubre context managers y generadores por separado. |
| `python-asyncio-cancelar-hilo-to-thread.md` | Ampliado; pendiente de revisión final | Distingue cancelación asyncio de futuros pendientes y en ejecución, con controles de executor y consecuencias para timeouts. |
| `python-asyncio-await-no-siempre-suspende.md` | Mantener y revisar | Investiga cuándo se cede el control, no solo el uso de `await`. |
| `python-asyncio-semaforo-cola-admision.md` | Ampliado; pendiente de revisión final | Distingue admisión y trabajo activo y añade fallo de consumidor con gather y TaskGroup; no mide memoria. |
| `python-gil-actualizaciones-perdidas-lock.md` | Mantener y revisar | Explica invariantes y límites del GIL con intercalación controlada. |
| `python-procesos-hilos-cpu-coste-arranque.md` | Mantener y revisar | Compara costes locales; contrastar con el módulo de executors y evitar extrapolaciones. |
| `python-main-import-identidad-estado-modulo.md` | Mantener y revisar | Explica identidad de módulos con un fallo reproducible. |
| `python-importacion-fallida-efectos-secundarios.md` | Ampliado; pendiente de revisión final | Prueba el fallo original y una inicialización local explícita con reintentos secuenciales; no cubre concurrencia ni efectos externos. |
| `typescript-tipos-estructurales-filtracion-datos.md` | Ampliado; pendiente de revisión final | Laboratorio con TypeScript 5.9.3 y JSON real compara proyección superficial y anidada; la validación de entrada se trata en el curso. |

También contrastar antes de nuevas entregas `cpu-profiling-nodejs-muestras-cuello-botella.md`, `memory-profiling-heap-snapshots-retencion-cache.md` y `dinero-tipos-validacion-typescript.md`. Sus preguntas son relacionadas, por lo que una nueva entrega debe declarar qué añade.

Los artículos publicados `aprender-python-despues-de-php-typescript.md`, `aprender-go-despues-de-php-typescript.md`, `aprender-rust-despues-de-php-typescript.md` y `elegir-lenguaje-python-go-rust-conclusion.md` tienen una finalidad comparativa. Pendiente una revisión separada de contenido, traducciones, enlaces y URL antes de proponer modificaciones. No se recomienda retirarlos por el mero hecho de incluir fundamentos.

## Prioridades para continuar

1. Leer íntegramente los borradores señalados para replantear, sus laboratorios y las lecciones equivalentes. Documentar la decisión final y, si procede, ejecutar la fusión o retirada conservando enlaces válidos.
2. Revisar técnicamente y editorialmente los borradores que se mantienen, incluidas versiones, fuentes, experimentos y afirmaciones. No darlos por completados por aparecer en este inventario.
3. Solo después proponer nuevos artículos con esta ficha mínima: pregunta y decisión, relación con cursos y publicaciones existentes, mecanismo, experimento o evidencia, límites y fuentes primarias.

Preguntas candidatas, no artículos aprobados ni lagunas confirmadas:

- **Python:** cómo cambian los costes de hilos y procesos entre trabajo Python y trabajo nativo; qué cambia con distintas configuraciones de CPython. Contrastar primero con `python-procesos-hilos-cpu-coste-arranque.md` y el curso de executors.
- **JavaScript/V8:** seguir una ruta de retención con snapshots y distinguir tamaño retenido de memoria total. Contrastar con el artículo de closures y el de memory profiling.
- **Node.js:** identificar dónde se acumula trabajo y cómo afecta a latencia bajo carga controlada; distinguir event loop, pool de trabajo y workers. Contrastar con el curso y los experimentos de CPU existentes.
- **TypeScript:** solo investigar coste y límites de inferencia si existe un caso y una medición que superen la lección 13, que ya trata tipos recursivos, diagnósticos y trazas; distinguir compilador, JavaScript generado y runtime.

Ninguna de estas preguntas implica que el tema no esté en la documentación oficial o en el curso. No se escribirán nuevos artículos hasta demostrar su aportación concreta.

## Revisión detallada: prototipos, streams y generadores

- **Prototipos:** la lección `00.javascript-fundamentals/10.command-dispatcher/02.cycle-2-prototypes.md` ya explica búsqueda, propiedades propias, sombreado y métodos compartidos; además comprueba que dos comandos comparten una función. El borrador se ha reorientado hacia un array mutable en el prototipo que hace que dos carritos compartan estado. El ejemplo introductorio se ejecutó por separado; los tests existentes cubren métodos compartidos y sombreado, no ese nuevo ejemplo. Mantener como borrador hasta completar revisión técnica y comprobar su valor frente al curso.
- **Buffers y streams:** los ciclos 1 y 2 de `01.nodejs-fundamentals/05.stream-log-pipeline` incluyen UTF-8 fragmentado con `StringDecoder`, `highWaterMark`, backpressure y errores en `pipeline`. El laboratorio del blog verifica reconstrucción, señal de presión y rechazo ante un error; acumula entrada y salida, por lo que no demuestra memoria acotada. Decisión: no publicar ambos borradores en su forma actual. Estudiar fusionarlos alrededor de un experimento de acumulación y límites de memoria o enlazar al curso; no se han borrado porque hay enlaces y prerrequisitos entre borradores.
- **Generadores:** `03.python-fundamentals/12.lazy-log-stream/01.cycle-1-iterators-and-generators.md` ya enseña ejecución diferida, `yield`, estado suspendido y listas frente a generadores. El borrador de iteración añade una medición local, pero debe demostrar mejor la retención del estado y sus límites antes de justificar una entrega separada. El de recursos investiga una cuestión más específica: `break` no cierra un generador retenido y `close` desencadena la limpieza. Se mantiene para revisión, sin afirmar que el curso no trate recursos o `finally` en otros contextos.
- **Módulos JavaScript y closures:** se han leído los borradores y sus pruebas existentes. Los enlaces vivos y la retención presentan preguntas diferenciadas, pero queda comparar íntegramente sus lecciones equivalentes y revisar las afirmaciones por versión; no se consideran listos para publicar.

Validación de esta revisión: pasaron seis tests existentes de JavaScript (closures, módulos y prototipos), tres de streams y cuatro de iteración Python. Estas pruebas no validan por sí solas la exactitud completa de los textos ni el material de los cursos. El nuevo ejemplo de estado compartido se comprobó con aserciones Node independientes.


## Revisión detallada: concurrencia, módulos y tipos

- **ES modules:** `00.javascript-fundamentals/21.module-plugin-loader/01.cycle-1-dynamic-esm.md` ya comprueba un contador exportado como live binding, importaciones repetidas y estado compartido. El borrador reproduce esencialmente esa pregunta. No publicarlo sin una investigación nueva y probada; los ciclos solo se mencionan, no se verifican en el laboratorio actual.
- **Event loop de Node:** la introducción `01.nodejs-fundamentals/00.introduction/02.event-loop-and-phases.md` ya cubre microtareas, timers y medición de bloqueo. La entrega del blog sobre una cadena acotada de microtasks aporta una demostración específica de retraso de `setImmediate`. Se conserva para revisión y se ha corregido su descripción para que describa ese experimento. El orden observado no garantiza equidad ni rendimiento.
- **Workers y CPU:** el curso `01.nodejs-fundamentals/11.worker-thread-pool` ya enseña offloading, transferencia y pools. El borrador del blog mide una petición HTTP ligera durante un trabajo; es complementario si se mantienen visibles sus limitaciones: un solo resultado por escenario, trabajo acotado por tiempo y ausencia de comparación de throughput o coste de pool. El artículo de CPU frente a espera responde a otra pregunta y no sustituye esa medición.
- **Python y asyncio:** `03.python-fundamentals/16.async-fetcher` enseña `TaskGroup`, cancelación cooperativa y semáforos. Los borradores del blog analizan, respectivamente, una espera ya lista que no suspende, la cancelación de una tarea con trabajo iniciado en otro hilo, y la diferencia entre limitar tareas activas y limitar admisión. Mantener esas preguntas; se ha precisado el título del artículo de cancelación para identificar el trabajo que continúa.
- **Python y CPU:** `03.python-fundamentals/17.concurrent-indexer` ya presenta procesos, colas, coste de arranque y serialización. El experimento del blog contrasta tres estrategias con cálculo Python y `spawn`, sin pool caliente ni comparación con cargas nativas. Conservar con esos límites y no inferir resultados para otras cargas o compilaciones.
- **Python y módulos:** los dos artículos sobre identidad y efectos de importación estudian fallos diferentes con procesos aislados; conservarlos para revisión técnica. No se ha completado una auditoría exhaustiva de todas las lecciones de Python sobre importación.
- **TypeScript:** el curso ya trata tipado estructural, borrado de tipos y validación. El borrador examina además qué sale en JSON y propone construir explícitamente la respuesta. Se precisa «campo interno» en el título: el ejemplo no usa el modificador `private`. Antes de publicar, añadir una prueba reproducible del fragmento y verificar la diferencia respecto al material de validación del curso. La lección 13 también cubre diagnósticos y rendimiento del type-checker, por lo que un nuevo artículo sobre ese tema debe demostrar un aporte adicional.

Validación de esta tanda: pasaron 14 pruebas de los siete laboratorios Python y cuatro pruebas de event loop y workers en Node. Comprueban los ejemplos automatizados, no todo el contenido editorial ni las afirmaciones generales. Continúa pendiente una revisión del resto de las lecciones y de los artículos publicados comparativos; no se ha cambiado el estado de publicación.

Revisión posterior de generadores: el borrador P016-ITERATORS se centra ahora en la retención del lote y una observación reproducida en CPython 3.12.3 tras `close`; conserva la URL y remite al artículo separado de recursos. Los resultados no se generalizan a otras versiones y no se ha medido RSS.

Revisión posterior de módulos ES: P013-MODULES conserva ID y URL y estudia dos identidades de componente y una dependencia compartida, con Node 22.22.0 y pruebas en proceso aislado. No se validan navegadores, loaders ni liberación de memoria.

Revisión posterior de snapshots: la lección 22 comparte una copia clonada y congelada en su raíz. Para estados anidados, el nuevo experimento distingue aislamiento del origen, de otros suscriptores y del historial; no modifica el curso. El `freeze` recursivo del ejemplo solo se aplica a un DTO restringido.

Revisión posterior de prototipos: P013-PROTOTYPES dispone de pruebas propias para el fallo de array heredado, sombreado, aislamiento por instancia y excepciones de asignación. El curso ya cubre la búsqueda y el sombreado ordinario; el borrador se centra en el diagnóstico y sus límites.

Revisión posterior de UTF-8: P015-BUFFERS conserva URL e ID, pero pasa de reconstrucción de fragmentos —cubierta por el curso— a políticas de error y efectos ya entregados. El laboratorio usa TextDecoder y una salida en memoria, no prueba atomicidad real ni integridad de transporte.

Revisión posterior de TypeScript: P014-STRUCTURAL incluye pruebas del compilador y de JSON serializado para una filtración anidada. El curso cubre validación de entrada; el caso se centra en el contrato de salida. No verifica HTTP ni autorización.

Revisión posterior de cancelación: P018-THREAD-CANCELLATION añade un control de ThreadPoolExecutor con un solo hilo, barreras y prueba de futuros pendiente/en ejecución. No predice el resultado de una carrera ni detiene una llamada bloqueante real.

Revisión posterior de closures: la lección 09 del curso enseña alcance y estado capturado. El borrador del blog investiga la vida del callback y lecturas de heap sin asumir un layout interno; el curso describe el entorno como trasladado al heap, una explicación de implementación que no se ha modificado aquí.
