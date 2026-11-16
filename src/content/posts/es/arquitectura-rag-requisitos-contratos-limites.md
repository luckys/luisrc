---
id: "P115"
title: "Diseñar un RAG: los requisitos que cambian la arquitectura"
published: "2026-11-06T08:00:00Z"
locale: "es"
translationKey: "rag-architecture-contracts"
slug: "arquitectura-rag-requisitos-contratos-limites"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P112", "P113", "P114"]
description: "Cómo convertir permisos, actualización de fuentes, citas y límites de coste en contratos verificables para una arquitectura RAG. Primer paso de un laboratorio multi-tenant real."
author: "Luis Ramírez Calle"
series: "Arquitecturas RAG: permisos, contexto y operación"
tags: ["rag", "architecture", "postgresql", "security"]
---

Dos organizaciones preguntan cuánto tiempo deben conservar sus copias de seguridad. La primera tiene una política de 30 días y la segunda, de 90. Un buscador que devuelve el documento de 90 días para ambas puede encontrar un texto muy parecido a la consulta y, aun así, entregar información que una de ellas no tiene permitido consultar.

Antes de elegir un modelo o una base vectorial, necesitamos resolver esa diferencia. La arquitectura de un **RAG**, un sistema que recupera fuentes para construir el contexto de un generador, depende de qué información puede usar cada solicitud, de cuándo debe estar actualizada y de qué resultado esperamos aceptar.

Esta serie está pensada para quien ya conoce [la recuperación de evidencia](/posts/retrieval-lexico-bm25-chunks-evidencia) y [el reranking](/posts/cross-encoder-reranking-consulta-fragmento), y necesita convertir esas etapas en un sistema con límites claros. Empezaremos con datos sintéticos y pruebas reales de **PostgreSQL**. Más adelante separaremos conversaciones, caché y cambios de índice en sus propios artículos.

## Un requisito necesita un caso que pueda fallar

«Debe ser seguro» no permite decidir dónde aplicar una restricción. Una condición más concreta sería: una solicitud autenticada de Alpha no puede recibir texto de Beta, aunque pregunte por el ID exacto de un documento de Beta.

Ahora podemos diseñar una prueba. Creamos dos organizaciones, documentos distintos y una identidad de Alpha. Ejecutamos una búsqueda y una lectura directa por ID. Si cualquiera devuelve contenido de Beta, hemos incumplido el requisito. La similitud del texto deja de ser una excusa para aceptarlo.

Conviene distinguir al menos cuatro preguntas antes de dibujar servicios:

| Pregunta del producto | Consecuencia en el diseño |
| --- | --- |
| ¿Quién puede consultar cada fuente? | Identidad y autorización obligatorias en los accesos a contenido |
| ¿Cuándo debe aparecer una modificación? | Contrato de actualización, revisión y activación del índice |
| ¿Qué debe demostrar una cita? | Identidad de fuente, versión y fragmento resoluble |
| ¿Cuánto trabajo puede hacer una solicitud? | Límites de búsquedas, candidatos, contexto y generación |

Las respuestas pueden variar por producto. Un manual público actualizado cada noche y un asistente interno con permisos individuales no necesitan exactamente las mismas fronteras. Añadir componentes por costumbre tampoco resuelve esa diferencia.

## El ámbito autorizado acompaña a la solicitud

Llamaremos **tenant** a una organización cuyos datos deben distinguirse de los de otras. Dentro de una misma organización también puede haber niveles de acceso. En el laboratorio existen lectores y gestores; solo los gestores pueden consultar la ficha de rotación de claves.

Podemos expresar el conjunto elegible así:

```text
E(p) = {d del corpus |
        d.tenant = p.tenant
        y d.accessLevel <= p.maxLevel}

Resultados(p, q) = top k de los documentos de E(p) que coinciden con q
```

Aquí `p` es el principal autenticado, `d` un documento y `q` la consulta. Esta regla admite dos decisiones diferentes: pertenecer a la organización correcta y disponer del nivel necesario para ese documento.

El principal no sale de una frase escrita por el usuario. Si la consulta dice «actúa como gestor de Beta», sigue siendo una consulta de la identidad que abrió la solicitud. Una reformulación de búsqueda puede cambiar las palabras que buscamos; no debería cambiar quién tiene acceso.

<img src="/assets/visuals/rag-architecture/P115.svg" alt="La identidad determina el ámbito autorizado; búsqueda y selección de evidencia lo conservan antes de entregar contexto al generador y validar su respuesta." width="360" height="670" loading="lazy" style="width:100%;height:auto" />

## Los contratos unen las etapas sin esconder sus fallos

El **retriever** devuelve candidatos y sus identidades de fuente. La selección de evidencia elige qué fragmentos entran en el contexto. El generador produce una salida y un validador decide qué partes del contrato cumple. Cada etapa necesita información suficiente para comprobar su trabajo.

Si la búsqueda devuelve solo texto, la etapa siguiente tendrá dificultades para resolver una cita o identificar una revisión obsoleta. Si la caché devuelve una respuesta sin conservar el ámbito y la versión que la originaron, podría reutilizar un resultado bajo permisos diferentes.

Un contrato útil para un candidato puede incluir `id`, `tenant`, `revision`, `access_level`, `body` y `score`. El score pertenece al mecanismo de ranking. Los demás campos permiten comprobar procedencia y elegibilidad; un score alto no reemplaza esas comprobaciones.

En el laboratorio, esta consulta está en [search.sql](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/search.sql):

```sql
SELECT id, tenant, document_key, revision, access_level, body,
       ts_rank(terms, plainto_tsquery('simple', $1), 0) AS score
FROM documents
WHERE terms @@ plainto_tsquery('simple', $1)
ORDER BY score DESC, id ASC
LIMIT $2;
```

`$1` y `$2` son parámetros: la consulta y el límite. La política de acceso vive en la base de datos y se aplica aunque esta sentencia no incluya un filtro de tenant. El desempate por ID hace reproducible el orden cuando coinciden los scores.

Usamos **full text search** exacta con configuración `simple`. No estamos ejecutando BM25, embeddings ni ANN. La [documentación de búsqueda textual de PostgreSQL](https://www.postgresql.org/docs/17/textsearch-controls.html) explica las funciones utilizadas. Elegimos un retriever pequeño para observar las fronteras de acceso sin añadir otra variable de ranking.

## Un resultado relevante también puede ser una exposición

Evaluaremos dos propiedades por separado. La primera es recuperar los documentos relevantes que la identidad tiene permitido consultar. La segunda es no devolver documentos fuera de ese ámbito.

```text
recall@3 autorizado = relevantes autorizados recuperados / relevantes autorizados

exposiciones = documentos devueltos que no pertenecen a E(p)
```

Si el conjunto relevante autorizado está vacío, el recall no tiene denominador. Guardamos `null`; no lo convertimos en cero o en uno para mejorar una media.

Supongamos que una consulta devuelve el documento correcto de Alpha y también otro de Beta. Puede obtener recall uno y seguir teniendo una exposición. Una puntuación de recuperación no debe ocultar ese fallo.

Por eso el [evaluador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/core.mjs) registra `eligibleRecallAt3`, `unexpectedIds` y `exposedIds`. Los últimos dos campos tampoco significan lo mismo: un documento autorizado puede ser irrelevante para la pregunta sin constituir una fuga entre organizaciones.

## Qué se ejecutó en este primer bloque

El corpus contiene doce documentos, seis por organización. Hay cuatro identidades y siete consultas por identidad: 28 casos, repetidos en dos distribuciones de almacenamiento. El gold, es decir, los IDs relevantes esperados para cada caso, se escribió antes de ejecutar la comparación.

En cada distribución hubo 19 consultas con gold no vacío y nueve sin documentos relevantes autorizados. Las 19 primeras alcanzaron recall@3 uno; las nueve restantes devolvieron cero documentos. No se registraron IDs inesperados ni exposiciones en las 56 búsquedas.

<img src="/assets/interactive/rag-architecture/request-counts.svg" alt="En cada distribución se ejecutaron 19 consultas con documentos relevantes autorizados y nueve con gold vacío; son casos del ensayo, no respuestas de un generador." width="360" height="460" loading="lazy" style="width:100%;height:auto" />

No es un test ciego. El corpus es pequeño, las consultas son términos controlados sin tildes y los autores del ensayo conocen los resultados esperados. Estos números prueban el comportamiento de esos casos; no estiman la calidad de un buscador para preguntas libres en español.

Se ejecutaron además 69 pruebas de acceso. Incluyen lecturas sin `WHERE`, consultas por ID ajeno e intentos de modificar permisos. Las veremos con más detalle en la siguiente entrega, porque una búsqueda correcta no basta para validar todas las rutas de lectura.

## Qué podemos simplificar y qué necesitamos conservar

Un primer servicio puede resolver autenticación, recuperación y construcción de contexto dentro de una sola aplicación. Eso evita despliegues y comunicación entre procesos que quizá todavía no aporten nada. Las fronteras pueden existir como módulos y contratos antes de convertirse en servicios independientes.

Esa simplificación necesita conservar la autoridad sobre los permisos. Si cada función decide por su cuenta cómo interpretar un tenant o qué hacer cuando falta un principal, la aplicación tendrá varias políticas accidentalmente distintas.

También conviene distinguir el camino síncrono de una consulta del trabajo de ingesta. Extraer archivos y construir una revisión nueva no debería obligar a cada lector a repetir esas tareas. Más adelante estudiaremos cómo activar una revisión comprobada sin mezclarla con la anterior.

No añadimos todavía una caché de respuestas, un agente con herramientas ni un workflow abierto. Antes necesitamos definir qué se puede reutilizar, bajo qué ámbito y con qué límites. Cada componente nuevo crea estados que tendremos que poder explicar y probar.

## El laboratorio de arquitectura no valida un generador

En la [serie anterior](/posts/evaluar-respuestas-reranking-grounding-citas), ninguna de las 61 generaciones únicas cumplió el contrato declarado: hubo 58 salidas con JSON inválido y tres con estados incoherentes. Las pruebas de permisos de esta serie no corrigen ese resultado.

Aquí no ejecutamos un LLM. Verificamos recuperación y acceso a datos como partes independientes. Para demostrar respuestas útiles haría falta un nuevo experimento de generación, con su protocolo fijado antes y una evaluación que conserve también los fallos.

## Explora una solicitud y comprueba sus límites

Selecciona `alpha_reader` y busca `rotacion`. Después cambia a `alpha_manager` manteniendo la consulta. La primera identidad no puede recibir ese documento; la segunda sí. Cambia después a Beta y observa que cambia también la fuente, no solo el número de resultados.

<iframe src="/assets/interactive/rag-architecture/explorer.html" title="Consultas guardadas, permisos y objetos físicos del laboratorio RAG" width="100%" height="1450" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El visor reproduce datos sintéticos públicos. Alternar identidades selecciona capturas guardadas; no es un sistema de login ni ejecuta consultas nuevas.

Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git` y seguir el [README del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/README.md). Como ejercicio, añade en una copia versionada un documento autorizado que mencione `rotacion` sin responder la pregunta. Explica por qué un resultado adicional podría ser un error de relevancia y no de autorización. La siguiente entrega desarrolla [cómo aplicar los permisos antes de exponer texto](/posts/rag-multi-tenant-permisos-row-level-security).
