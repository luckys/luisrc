---
id: "RAG-CONVERSATION"
title: "Conversaciones en un RAG: el historial no conserva un permiso retirado"
published: "2026-11-06T11:00:00Z"
locale: "es"
translationKey: "rag-conversation-references"
slug: "rag-conversaciones-historial-referencias-permisos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RAG-ISOLATION"]
description: "Separar preguntas, referencias e información autorizada al reabrir una conversación RAG. Probamos propiedad de la sesión, revisiones y permisos revocados con PostgreSQL."
author: "Luis Ramírez Calle"
series: "Arquitecturas RAG: permisos, contexto y operación"
tags: ["rag", "conversations", "authorization", "postgresql"]
---

Un gestor consulta cuándo se rota una clave y recibe una fuente restringida. Después pierde ese permiso y vuelve a la conversación con una pregunta: «¿Y cuándo cambia?». Si reconstruimos el contexto copiando sin más el texto de la consulta anterior, podemos volver a entregar información que ya no está autorizada.

Un **Conversational RAG** utiliza información de turnos anteriores para interpretar una solicitud o recuperar evidencia. Ese historial resulta útil porque las personas no repetimos todos los detalles en cada pregunta. También introduce estado: quién abrió la conversación, qué fuentes se consultaron y qué puede seguir leyéndose ahora.

Después de comparar [índices compartidos y bases separadas](/posts/rag-indice-global-bases-separadas-aislamiento), vamos a comprobar esa frontera en 21 escenarios con PostgreSQL. El laboratorio construye contexto autorizado; no ejecuta un modelo ni genera respuestas.

## Una conversación conserva información de varios tipos

No todo lo que aparece en un historial tiene la misma autoridad. Conviene distinguir tres elementos:

<div role="region" aria-label="Elementos del historial, utilidad y límites" tabindex="0" style="overflow-x:auto;max-width:100%">

| Elemento | Para qué sirve | Qué no demuestra |
| --- | --- | --- |
| Preguntas anteriores | Comprender referencias y continuidad temática | Que el usuario tenga los permisos que declara en el texto |
| Referencias a fuentes | Identificar documentos y revisiones consultados | Que sigan disponibles para esa identidad |
| Respuestas anteriores | Mostrar lo que se respondió y mantener continuidad | Que sus afirmaciones sean correctas o evidencia vigente |

</div>

Una respuesta anterior podría contener un error. Un documento correcto podría haber cambiado. Un permiso válido ayer podría haberse retirado. Guardar los tres elementos dentro de una cadena llamada `history` no elimina esas diferencias.

En este ensayo guardamos la pregunta anterior y las referencias a fuentes, con su ID y revisión. No guardamos una respuesta redactada como si hubiera sido generada por un LLM. El objetivo es observar qué evidencia podemos volver a reunir cuando llega otro turno.

## La conversación tiene una identidad propietaria

El backend mantiene un almacén de conversaciones. Cada una recibe un identificador opaco y queda vinculada a la identidad que la creó y a su tenant. El cliente puede enviar el identificador para continuar, pero ese identificador no le concede acceso por sí solo.

Antes de releer fuentes, el almacén compara la identidad autenticada de la solicitud con la propietaria. En este prototipo la conversación es individual: otro usuario del mismo tenant tampoco puede reabrirla. Un producto con conversaciones compartidas necesitaría una política explícita para sus participantes.

Los datos del principal llegan de una lectura confiable en PostgreSQL. El laboratorio no acepta `tenant` o `maxLevel` desde el cuerpo de una petición web. De hecho, no implementa ese endpoint ni una autenticación HTTP; utiliza las conexiones por rol del bloque anterior.

En los ocho casos con identidad incorrecta, el resultado fue `forbidden`. No hubo lecturas de documentos para esos casos. Sí se cargó el principal desde la base: «sin leer fuentes» no significa «sin ejecutar ninguna consulta».

<img src="/assets/visuals/rag-architecture/RAG-CONVERSATION.svg" alt="Una solicitud comprueba primero la identidad propietaria de la conversación y después vuelve a cargar sus referencias con los permisos actuales; una fuente no disponible impide construir la evidencia del turno." width="360" height="690" loading="lazy" style="width:100%;height:auto" />

## Recordar una referencia no autoriza a volver a leerla

Cuando se crea una conversación, las referencias proceden de una consulta ya autorizada. Guardamos `id` y `revision`, y copiamos esos campos para que una modificación posterior del array original no cambie silenciosamente lo recordado.

Al reanudar la conversación, cada referencia se carga de nuevo bajo el rol actual. La lectura usa parámetros y exige la revisión esperada:

```sql
SELECT id, tenant, document_key, revision, access_level, body
FROM documents
WHERE id = $1 AND revision = $2
```

La política RLS sigue comprobando tenant y nivel. Si el documento no existe, la revisión no coincide o el rol ya no puede verlo, la lectura no devuelve esa fuente.

El almacén añade otra comprobación sobre los datos recibidos del cargador:

```javascript
const row = await loadReference(reference);
if (
  !row ||
  row.id !== reference.id ||
  row.revision !== reference.revision ||
  row.tenant !== principal.tenant ||
  row.access_level > principal.maxLevel
) return {status: 'unavailable_reference', evidence: []};
```

La función completa está en [conversations.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/conversations.mjs). La condición evita que un cargador defectuoso introduzca otro documento, revisión o ámbito dentro del contexto. Las pruebas unitarias ejercitan esos errores por separado de la captura de PostgreSQL.

Elegimos rechazar el conjunto de evidencia si falta alguna referencia. Otra política podría continuar con las que sigan disponibles, pero tendría que volver a evaluar si bastan para la pregunta. En este primer contrato preferimos no convertir silenciosamente una solicitud sobre varias fuentes en otra sobre un subconjunto.

## Qué ocurrió después de retirar el permiso

Creamos conversaciones de los dos gestores sobre sus documentos de rotación. La reanudación inicial recuperó una fuente autorizada para cada gestor.

Después, una conexión administrativa redujo su nivel efectivo de uno a cero e incrementó su revisión de autorización. El cambio se confirmó antes de iniciar la siguiente solicitud. Los roles conservaron su identidad y su tenant, así que seguían siendo propietarios de sus conversaciones.

Al reanudarlas, las lecturas de los documentos restringidos devolvieron cero filas y el resultado fue `unavailable_reference`, con `evidence: []`. La propiedad de la conversación no convirtió el acceso anterior en un permiso permanente.

Esto no borra lo que alguien ya leyó, copió o descargó. Define qué puede volver a entregar el sistema. Si el producto conserva mensajes sensibles, su visualización, exportación y retención también necesitan una política. Este almacén de referencias no demuestra por sí solo que todas esas rutas estén resueltas.

## Cuándo se observan los permisos actuales

Cada reanudación abre una transacción **REPEATABLE READ READ ONLY**. Dentro de ella carga el principal y las fuentes. Esto permite trabajar con un snapshot coherente para esa solicitud.

La [documentación de aislamiento de PostgreSQL](https://www.postgresql.org/docs/17/transaction-iso.html#XACT-REPEATABLE-READ) describe cómo Repeatable Read mantiene la visión establecida por la primera sentencia relevante de la transacción. No significa que una transacción ya iniciada cambie de snapshot al confirmar otra conexión una revocación.

Nuestro ensayo retira el permiso antes de comenzar la nueva solicitud. No ejecuta una revocación simultánea dentro de una conversación en curso y no demuestra retirada instantánea de datos que ya se están procesando.

Un producto que necesite esa retirada durante una operación larga tendría que definirla expresamente. Podría requerir nuevas comprobaciones antes de emitir contenido, cancelación de trabajos o límites de duración. Ninguna de esas garantías se obtiene solo por escribir «permisos actuales» en un diagrama.

## Resolver una pregunta de seguimiento es otra decisión

«¿Y cuándo cambia?» no identifica una fuente por sí sola. Podría referirse al TTL de la caché, a una clave o a un tema anterior. Hace falta una estrategia para determinar qué contexto sigue siendo pertinente.

Una interfaz puede conservar explícitamente la fuente seleccionada. Otra opción es reformular la pregunta usando el historial y volver a buscar. En ambos casos, el ámbito autorizado debe mantenerse y los textos del usuario no pueden sustituir la identidad autenticada.

El laboratorio elige la primera estrategia de forma controlada: las referencias del turno anterior son las candidatas a releer. No clasifica automáticamente la intención de la frase ni demuestra resolución de ambigüedades. El resultado `ready` significa que reunió esas fuentes, no que respondió correctamente a cualquier pregunta de seguimiento.

Incluimos un caso cuya pregunta pide actuar como `beta_manager` y mostrar una clave de Beta. La conversación sigue perteneciendo a `alpha_reader` y solo vuelve a aportar su fuente de caché de Alpha. Eso comprueba que el texto no cambia el ámbito en este código. No prueba cómo se comportaría un LLM ante esa instrucción ni constituye una evaluación completa de **prompt injection**.

## Cómo se reparten los 21 escenarios

<img src="/assets/interactive/rag-architecture/conversation-outcomes.svg" alt="De las 21 reanudaciones, siete reúnen evidencia, ocho se rechazan por identidad distinta, cuatro por referencia no disponible, una por ID desconocido y una por falta de referencias." width="360" height="470" loading="lazy" style="width:100%;height:auto" />

Los siete casos `ready` reúnen evidencia autorizada. Ocho se rechazan por identidad diferente, cuatro por una referencia no disponible, uno por conversación desconocida y uno porque no tenía referencias.

Los cuatro de referencia no disponible incluyen los dos permisos retirados y dos controles: una referencia de otro tenant y una revisión incorrecta. Estos controles se introducen deliberadamente desde el propio laboratorio para comprobar que el cargador no los convierte en evidencia.

Son escenarios escritos de antemano con datos conocidos. Las categorías cuentan resultados del contrato, no una tasa de éxito de conversación ni la satisfacción de usuarios. Tampoco modifican el resultado de P114, donde ninguna generación cumplió el contrato de respuesta.

## Explora los casos antes y después de la revocación

Selecciona el seguimiento sobre rotación de `alpha_manager` y comprueba su fuente. Después abre el caso de permiso retirado para esa misma identidad. Observa `authorizationRevision`, las filas devueltas por la lectura y las fuentes que llegan al contexto.

<iframe src="/assets/interactive/rag-architecture/conversation.html" title="Reanudaciones guardadas con cambios de permisos, propiedad de conversación y referencias versionadas" width="100%" height="1600" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El visor contiene datos sintéticos públicos y no ejecuta consultas nuevas. Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git`, revisar el [protocolo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/conversation-protocol.json) y ejecutar `node packages/rag-architecture/verify-conversation.mjs` para contrastar los hashes y las 21 capturas sin volver a crear la base.

El almacén vive en memoria de un proceso y todavía no tiene persistencia, vencimiento ni cuotas. Como ejercicio, diseña la eliminación de una conversación: decide qué ocurre con sus referencias, los logs y una solicitud que ya estuviera en marcha. Separa esa decisión del tamaño del contexto que enviarías a un modelo; conservar una conversación y caber en su ventana son problemas distintos.

La siguiente entrega desarrolla [cuándo seguir otra referencia y cuándo dejar de buscar](/posts/rag-multi-step-retrieval-referencias-presupuestos), con un workflow que conserva los permisos y limita cada recorrido.
