---
id: "RETRIEVAL-FILTERS"
title: "Filtros de metadata: aplicarlos después del top k puede dejarte sin resultados"
published: "2026-11-04T11:00:00Z"
locale: "es"
translationKey: "retrieval-filters"
slug: "retrieval-filtros-metadata-antes-despues-top-k"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RETRIEVAL-RRF"]
description: "Elegibilidad, top k y orden de operaciones con metadata. Comparamos filtros antes y después del corte y distinguimos este contrato de un prefilter nativo de ANN o un sistema de permisos."
author: "Luis Ramírez Calle"
series: "Recuperar evidencia: búsqueda léxica, densa e híbrida"
tags: ["retrieval", "rag", "search", "evaluation"]
---

Pedimos tres resultados de una fuente que tenía cuatro chunks disponibles. El sistema devolvió cero. Había buscado primero en todo el corpus y eliminado después los tres candidatos que no cumplían el filtro.

Un **filtro de metadata** decide qué documentos son elegibles: idioma, origen, tipo, fecha u otra propiedad definida por el sistema. Su efecto depende de dónde lo aplicamos en el recorrido de búsqueda. Filtrar antes de elegir el top k y filtrar ese top k ya elegido son operaciones diferentes.

Después de [combinar rankings con RRF](/posts/rrf-fusion-rankings-bm25-vectores), vamos a separar esa decisión de la señal de similitud. Mantendremos los scores y compararemos qué candidatos llegan al resultado final.

## La metadata necesita una procedencia y un contrato

Los trece chunks conservan el identificador de su documento. Añadimos como metadata su tipo de origen, PDF o HTML, y el idioma español del corpus controlado. No usamos esas propiedades como palabras extra dentro del texto indexado.

Esto permite pedir solo COLUMNS sin modificar la pregunta para que mencione repetidamente ese nombre. La restricción se expresa en un campo estructurado y el contenido se ordena mediante el retriever elegido.

En otro sistema habría que decidir quién asigna cada atributo, qué valores admite y cómo se mantiene al cambiar una versión. Un idioma inferido automáticamente tendría errores que evaluar; aquí lo conocemos por construcción. Un campo ausente tampoco debería adquirir un significado implícito distinto en cada servicio.

## El orden de operaciones cambia el conjunto devuelto

Imagina un ranking de cuatro IDs: A, B, C y D. Solo B y D cumplen la condición, y pedimos dos resultados.

```text
Filtrar antes:  A B C D → B D → top 2 → B D
Filtrar después: A B C D → top 2 → A B → B
```

En la segunda variante no se vuelve a buscar para rellenar la posición eliminada. El resultado puede tener menos de k elementos aunque existan más candidatos elegibles en posiciones profundas.

La función del laboratorio hace explícita esa diferencia:

```javascript
return placement==='before'?ranking.filter(allowed).slice(0,k):ranking.slice(0,k).filter(allowed);
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/ranking.mjs) valida campos, k y posición del filtro. También exige metadata para cada ID; una entrada desconocida es un error, no una invitación a admitirla por defecto.

<img src="/assets/visuals/retrieval-strategies/RETRIEVAL-FILTERS.svg" alt="Dos recorridos sobre un ranking fijo: filtrar elegibles antes de top 3 o filtrar solo los tres elegidos. El segundo no repone candidatos eliminados." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## F01 encuentra tres resultados o ninguno con BM25

F01 utiliza Q04, sobre el destino de una restauración de prueba y la protección de producción. El filtro exige `documentId = COLUMNS`. Esa fuente aporta cuatro chunks y contiene alternativas gold para los dos hechos requeridos.

Si filtramos el ranking BM25 antes del top 3, obtenemos tres chunks elegibles y cobertura uno. Si recortamos primero a tres, todos proceden de otras fuentes y el filtro deja **cero resultados**.

En los rankings denso y RRF, el filtrado posterior conserva uno de los tres, con cobertura 0,9. Filtrar antes permite tres y cobertura uno. El hecho de conservar algún texto no implica que ya esté toda la evidencia.

<img src="/assets/interactive/retrieval-strategies/filter-counts.svg" alt="F01 con cuatro chunks elegibles: filtrar antes devuelve tres para BM25, denso y RRF. Después del top 3 quedan respectivamente cero, uno y uno." width="360" height="420" loading="lazy" style="width:100%;height:auto" />

No todos los casos cambian. F06 acepta cualquier PDF y conserva el top 3 en las dos variantes. Mostrarlo evita convertir un mecanismo que puede perder candidatos en la afirmación de que siempre lo hará.

## Filtrar este ranking exacto no ejecuta un prefilter nativo

Calculamos rankings completos sobre trece candidatos y aplicamos el predicado antes o después del corte. Para BM25 y coseno exacto, filtrar antes del top k equivale en resultados a ordenar los candidatos elegibles con los mismos scores globales.

Eso no demuestra un ahorro de cómputo: ya calculamos los rankings. Tampoco reconstruimos el índice BM25 dentro de cada filtro. Si lo hiciéramos, cambiarían estadísticas de frecuencia y longitud, y estaríamos comparando otra política.

Con RRF, filtramos su unión ya fusionada y limitada por las ventanas de los hijos. No estamos aplicando el filtro dentro de cada retriever antes de generar esas ventanas. Ambas estrategias pueden producir candidatos y aportaciones diferentes.

La expresión «antes» necesita, por tanto, una referencia: antes del top k, de ANN, de la ventana de cada hijo o de la fusión. Un diagrama con esas posiciones evita que dos equipos implementen políticas distintas bajo el mismo nombre.

## En ANN también importa cuántos candidatos sobreviven

Un índice aproximado explora parte del espacio. Si después elimina muchos candidatos por una condición, puede devolver menos de k. La [documentación de pgvector sobre filtering](https://github.com/pgvector/pgvector#filtering) explica este comportamiento y las exploraciones iterativas que pueden ampliar candidatos.

Ese mecanismo depende del motor y de su configuración. Este ensayo no ejecuta una prueba nueva de ANN ni mide la latencia de dichas exploraciones. Usamos el ranking exacto para aislar el efecto de recortar antes o después.

Rellenar resultados tampoco crea evidencia donde no existe. Si el filtro excluye todas las fuentes capaces de responder, ampliar candidatos solo añadirá otros textos elegibles.

## El gold debe ser compatible con el filtro

F04 pide el procedimiento de un checksum incorrecto, pero restringe la búsqueda a COLUMNS. La evidencia etiquetada para esa pregunta solo aparece en RUNBOOK. El evaluador marca el caso como **incompatible con el filtro**, en vez de fingir que faltó recuperar una alternativa que el sistema tenía permitido devolver.

F05 exige inglés y no tiene ningún chunk elegible. Ambas posiciones devuelven cero. El visor distingue ese vacío del de F01, donde sí había evidencia compatible que el corte dejó fuera.

La evaluación conserva número de elegibles, resultados devueltos y compatibilidad del gold. Para filtros compatibles, calcula la cobertura usando únicamente alternativas permitidas. Esa separación ayuda a discutir si el problema está en la petición, en el corpus o en el ranking.

## Un filtro de tema no constituye autorización

El laboratorio filtra origen, tipo e idioma. No implementa ACL ni aislamiento de usuarios. Una regla de acceso necesita metadata fiable y aplicación obligatoria en los componentes que puedan exponer contenido, incluidos contexto, citas y caché.

No deberíamos aceptar que una reformulación de la consulta elimine una restricción de acceso. La autorización pertenece a un contrato diferente de la similitud o de la intención textual del usuario.

## Visor y ejercicio de diagnóstico

En **Filtros**, compara F01 con F05. Ambos pueden devolver cero después del corte, pero solo F01 tiene candidatos elegibles y evidencia compatible. Revisa después F03: dos resultados posteriores ya bastan para cubrir la evidencia, aunque el corte pedido fuera tres.

<iframe src="/assets/interactive/retrieval-strategies/explorer.html" title="Filtros antes y después de top 3 con elegibilidad y compatibilidad del gold" width="100%" height="1060" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

Como ejercicio, dibuja dónde colocarías el filtro si cada hijo de una búsqueda híbrida debe aportar diez candidatos elegibles. Compáralo con filtrar después de RRF y explica qué listas necesitarías conservar para auditarlo.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/retrieval-strategies) guarda seis filtros y sus [36 resultados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/results/retrieval.json). Clona `git clone https://github.com/luckys/luisrc-blog-examples.git`, instala con pnpm y ejecuta las comprobaciones del README. La siguiente entrega estudia [multi-query](/posts/multi-query-retrieval-parafrasis-fusion), manteniendo separadas las restricciones estructuradas de las formulaciones del texto.
