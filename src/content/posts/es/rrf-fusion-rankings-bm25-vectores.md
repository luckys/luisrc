---
id: "RETRIEVAL-RRF"
title: "RRF: combinar BM25 y vectores sin confundir sus scores"
published: "2026-11-04T10:00:00Z"
locale: "es"
translationKey: "retrieval-rrf"
slug: "rrf-fusion-rankings-bm25-vectores"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["RETRIEVAL-DENSE"]
description: "Reciprocal Rank Fusion paso a paso: posiciones, constante, ventana, identidad y empates. Un caso real donde combinar rankings deja fuera la evidencia."
author: "Luis Ramírez Calle"
series: "Recuperar evidencia: búsqueda léxica, densa e híbrida"
tags: ["retrieval", "rag", "search", "evaluation"]
---

BM25 había colocado primero el fragmento que respondía a la pregunta. Después de combinarlo con la búsqueda densa, quedó cuarto. La fusión fue correcta según su fórmula y perdió la evidencia del top 3.

Una búsqueda **híbrida** utiliza varias señales para recuperar u ordenar resultados. Combinar una señal léxica y otra densa puede aprovechar sus diferencias, pero también introduce una política nueva. Esa política decide cómo trata acuerdos, desacuerdos y candidatos que aparecen solo en una lista.

Después del [retrieval denso](/posts/retrieval-denso-embeddings-consultas-coseno), utilizaremos **Reciprocal Rank Fusion**, o **RRF**, sobre las listas guardadas de BM25 y coseno. No cambiaremos los chunks ni el gold para favorecer la combinación.

## Sumar scores exige una interpretación que todavía no tenemos

Un score BM25 de 6 y un coseno de 0,7 no comparten unidad ni escala. Sumarlos directamente da una ventaja numérica a la señal cuyos valores sean mayores, sin demostrar que deba tener más influencia.

Una suma ponderada puede ser una política válida si definimos cómo normalizar, tratamos candidatos ausentes y evaluamos pesos con datos adecuados. Multiplicar una señal por un factor cambia el resultado; por eso esos pesos no son un detalle decorativo.

RRF elige otra entrada: **la posición de cada candidato**, en vez de su score original. Si BM25 sigue ordenando igual tras multiplicar todos sus scores por diez, su aportación a RRF permanece igual. Perdemos la magnitud de las diferencias entre scores y conservamos el orden.

## Cada lista aporta según la posición del candidato

La fórmula suma una contribución por cada lista donde aparece el chunk:

```text
RRF(chunk) = suma de 1 / (C + posición)
```

Las posiciones empiezan en uno. **C** es una constante positiva; aquí fijamos 60. Un candidato ausente no recibe contribución de esa lista. La [documentación de RRF de Elasticsearch](https://www.elastic.co/docs/reference/elasticsearch/rest-apis/reciprocal-rank-fusion) describe esta combinación por rangos y sus parámetros.

Si un chunk ocupa los puestos uno y nueve, recibe `1/61 + 1/69`, aproximadamente 0,030886. Otro en los puestos cuatro y uno recibe `1/64 + 1/61`, aproximadamente 0,032018. El segundo queda por delante aunque no haya sido el primero de ambas listas.

Estos valores son puntuaciones de la fusión. No son probabilidades, y un resultado de 0,032 no significa un 3,2% de acierto.

## La constante cambia cuánto pesan las diferencias de rango

Con una constante pequeña, pasar del primer puesto a uno más lejano cambia más la contribución relativa. Una constante grande suaviza esas diferencias y puede favorecer la presencia en varias listas.

Ninguna de las dos políticas garantiza que el acuerdo corresponda a una evidencia correcta. Dos señales pueden coincidir en un fragmento temáticamente parecido y pasar por alto una instrucción específica.

El ensayo fija C = 60 antes de ejecutar los rankings. El visor permite variar la constante para entender la fórmula, pero esa exploración posterior no equivale a validar un parámetro con preguntas nuevas.

## La ventana limita quién puede recibir una contribución

Además de C, fijamos una **ventana de diez candidatos por lista**. Solo esas posiciones participan en la fusión. El top k final es otro parámetro: evaluamos tres resultados después de fusionar.

Un chunk situado undécimo en una señal queda fuera de esa contribución, aunque lo hubiéramos calculado en el ranking completo. Si no aparece dentro de la ventana de ninguna lista, RRF ni siquiera lo tiene como candidato.

La ventana puede cambiar el resultado antes de tocar la constante. Al ampliar candidatos también cambia el trabajo necesario en un sistema real; este laboratorio guarda las listas completas y no mide latencia de un servicio.

## La identidad evita contar el mismo candidato dos veces

Unimos por **ID de chunk versionado**. Dos filas de diferentes retrievers que apuntan al mismo ID son un candidato con dos contribuciones. Dos textos visibles iguales con IDs de representación distintos siguen siendo candidatos distintos.

Dentro de una misma lista, un ID repetido es un error. Contarlo dos veces daría a ese retriever una influencia que el protocolo no ha autorizado.

### Repetir una lista también cambia su influencia

Imagina dos listas completas sobre A y B: la léxica ordena `[B, A]` y la densa `[A, B]`. Con C=60, ambos candidatos suman `1/61 + 1/62`. Hay empate y nuestra regla de ID coloca A primero.

Si añadimos una tercera lista idéntica a la léxica, B suma `2/61 + 1/62`, aproximadamente **0,048916**, y A suma `2/62 + 1/61`, aproximadamente **0,048652**. B pasa primero. No se repitió ningún ID *dentro* de una lista; se contó dos veces la misma señal entre listas.

El [control ejecutable](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/duplicate-signal.mjs) muestra las contribuciones. En multi-query, distintas formulaciones pueden producir rankings muy correlacionados: añadir más listas puede cambiar el peso efectivo de una familia de señales, aunque cada una cumpla el contrato por separado. Esto no implica que debamos eliminar automáticamente listas parecidas; hay que declarar la política y evaluar su efecto sobre consultas reservadas.

El núcleo de la función conserva rango y procedencia de cada aporte:

```javascript
const rank=position+1,contribution=1/(constant+rank),item=byId.get(row.id)??{id:row.id,score:0,contributions:[]};
item.score+=contribution;item.contributions.push({listIndex,rank,contribution});byId.set(row.id,item);
```

La [implementación completa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/ranking.mjs) valida parámetros, recorta cada lista a la ventana y ordena por score descendente. Resuelve empates por ID para que la auditoría no dependa de un orden accidental de inserción.

<img src="/assets/visuals/retrieval-strategies/RETRIEVAL-RRF.svg" alt="Rankings BM25 y denso se recortan a diez candidatos por lista. Cada ID recibe contribuciones según posición, se suman con constante 60 y se ordena el resultado antes del top 3." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

## Q14 muestra una regresión de la combinación

La pregunta sobre métricas de caché requiere el texto de COLUMNS `[64,96)`. BM25 lo sitúa primero y el retriever denso, noveno. Ambos puestos entran en la ventana diez, así que recibe las dos contribuciones del ejemplo anterior: 0,030886.

RUNBOOK `[128,160)` ocupa el cuarto puesto léxico y el primero denso. Su suma es 0,032018 y encabeza RRF. Otros dos fragmentos también superan al que contiene la evidencia, que queda **cuarto**.

<img src="/assets/interactive/retrieval-strategies/rrf-contributions.svg" alt="Los cuatro primeros resultados RRF de Q14 y sus aportes BM25 y denso. COL64 contiene la evidencia pero suma menos que los tres resultados anteriores." width="360" height="520" loading="lazy" style="width:100%;height:auto" />

La cobertura de Q14 pasa de uno con BM25 a cero con el top 3 híbrido. La fusión no perdió el candidato de su unión: cambió su posición. Es una distinción útil para decidir si investigar la profundidad de candidatos, la regla de combinación o el presupuesto final de contexto.

## La fusión también recupera una pérdida del retriever denso

En Q12, sobre invalidación de caché, denso cubre 0,4 y RRF llega a uno. Hay un caso favorable para la combinación que debemos mostrar junto a Q14.

En las ocho preguntas test con respuesta, RRF alcanza cobertura **0,8542** y completa **6 de 8**. Mejora las cifras del retriever denso de este ensayo, pero queda por debajo de BM25, con cobertura 0,9792 y siete completas.

El resultado no respalda sustituir la baseline solo porque el sistema híbrido incluya más tecnología. Tampoco demuestra que RRF sea una mala opción general: los modelos, el corpus, las preguntas y la configuración de este ensayo delimitan lo observado.

## Visor: cambia la fórmula manteniendo fijas las listas

En **Fusión RRF**, selecciona Q14 y conserva constante 60 y ventana 10 para ver la captura. La tabla muestra ambos rangos, cada aporte y la suma. Cambia después un parámetro para explorar una simulación local.

<iframe src="/assets/interactive/retrieval-strategies/explorer.html" title="RRF con contribuciones por lista y simulación local de constante y ventana" width="100%" height="1060" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

No se ejecuta otra búsqueda. Como ejercicio, reduce la ventana a uno y explica qué candidatos desaparecen. Después busca un empate y comprueba la regla de orden. Anota la hipótesis de una nueva configuración antes de evaluarla con otro conjunto de preguntas.

## Código y pruebas de la fusión

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/retrieval-strategies) conserva los dos rankings originales, la fusión y [pruebas de escala, posiciones y duplicados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/retrieval-strategies/tests/ranking.test.mjs). Clona `git clone https://github.com/luckys/luisrc-blog-examples.git` e instala con pnpm según el README.

```sh
pnpm --filter @luisrc-examples/retrieval-strategies test
pnpm --filter @luisrc-examples/retrieval-strategies verify
```

La siguiente entrega introduce [filtros de metadata](/posts/retrieval-filtros-metadata-antes-despues-top-k), donde importa tanto el criterio de elegibilidad como el momento en que lo aplicamos.
