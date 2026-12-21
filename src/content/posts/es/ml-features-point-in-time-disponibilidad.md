---
id: P158-FEATURE-AVAILABILITY
title: 'Una feature puede ser anterior a la predicción y aun así venir del futuro'
published: 2026-12-21T12:45:00Z
locale: es
translationKey: ml-features-point-in-time-availability
slug: ml-features-point-in-time-disponibilidad
draft: true
status: draft
level: avanzado
prerequisites: [P158-VERSION]
description: 'Construye un join histórico que distingue cuándo ocurrió un evento de cuándo estuvo disponible para una predicción.'
author: 'Luis Ramírez Calle'
series: 'MLOps e inferencia'
tags: [mlops, datos, leakage, sql]
---

Un modelo decide a las 12:00. Al reconstruir sus datos de entrenamiento, encontramos una característica con fecha de evento 11:55 y la incorporamos: parece anterior a la decisión. Pero esa característica llegó a las 12:05. El modelo en producción no pudo haberla visto a las 12:00.

La diferencia importa todavía más cuando una fuente corrige registros antiguos. Un histórico consultado hoy puede contener la versión corregida de un dato que no existía cuando se tomó la decisión. Filtrar únicamente por la fecha del evento no reproduce necesariamente el estado conocido en aquel momento.

![Un evento ocurre a las 11:55, una decisión se toma a las 12:00 y el dato no está disponible hasta las 12:05](/assets/visuals/ml-features-temporales/dos-relojes.svg)

## Dos preguntas temporales para cada fila

Para nuestro ejemplo distinguimos:

- **Tiempo del evento:** a qué momento se refiere el valor de la característica.
- **Disponibilidad:** cuándo pudo utilizarlo el sistema que tomaba decisiones. Debe representar esa disponibilidad real, no simplemente la fecha en que alguien rehízo una tabla histórica.
- **Tiempo de decisión:** cuándo se necesitaba la predicción.

Un join histórico puede buscar el último evento anterior a cada decisión. Para reproducir la información conocida también debe excluir las versiones que se hicieron disponibles después. La [documentación de Feast sobre point-in-time joins](https://docs.feast.dev/getting-started/concepts/point-in-time-joins) describe la búsqueda hacia atrás y la ventana TTL; la [documentación de desarrollo de Feast](https://github.com/feast-dev/feast/blob/master/docs/getting-started/concepts/point-in-time-joins.md) distingue además el filtrado por fecha de creación. Los detalles y la compatibilidad dependen de la versión y del almacén configurado.

## Una corrección tardía cambia el resultado

Usamos datos ficticios del 1 de enero de 2026, con una ventana máxima de 45 minutos desde el evento:

| ID | Entidad | Evento UTC | Disponible UTC | Valor |
| --- | --- | --- | --- | ---: |
| 1 | A | 11:30 | 11:31 | 2 |
| 2 | A | 11:55 | 12:05 | 7 |
| 3 | A | 11:55 | 12:12 | 9 |
| 4 | A | 12:08 | 12:08 | 8 |
| 5 | B | 11:50 | 11:50 | 4 |

Para la entidad A a las **12:00**, los IDs 2 y 3 tienen una fecha de evento anterior, pero ninguno estaba disponible aún. Si solo filtramos por evento y, en caso de empate, elegimos la versión de disponibilidad más reciente, obtenemos el ID 3 y el valor `9`: una corrección futura. Al añadir la condición de disponibilidad, elegimos el ID 1 y el valor `2`.

Para A a las **12:10**, el ID 4 ya es elegible y tiene el evento más reciente: el resultado es `8`. Para A a las **13:20**, todos los eventos quedan fuera de la ventana de 45 minutos y conservamos la decisión con valor ausente. La ausencia no equivale automáticamente a cero.

<iframe src="/assets/interactive/ml-features-temporales/explorer.html" title="Comparar selección por fecha del evento y por disponibilidad de la característica" loading="lazy" width="100%" height="760" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor en una página completa](/assets/interactive/ml-features-temporales/explorer.html). Usa los mismos datos ficticios del laboratorio; no consulta una feature store.

## Una consulta que conserva también las filas sin dato

Este fragmento utiliza SQLite. Las fechas son minutos enteros UTC desde el comienzo del día; el límite inferior del TTL y ambos cortes superiores son inclusivos, por decisión del ejemplo.

```sql
SELECT d.id, (
    SELECT f.id
    FROM features f
    WHERE f.entity = d.entity
      AND f.event_min <= d.decision_min
      AND f.event_min >= d.decision_min - :ttl
      AND f.available_min <= d.decision_min
    ORDER BY f.event_min DESC, f.available_min DESC, f.id DESC
    LIMIT 1
) AS feature_id
FROM decisions d
ORDER BY d.id;
```

La subconsulta elige primero el evento más reciente elegible y después la última versión disponible de ese evento. Si hay empate en ambos tiempos, usa el ID mayor para que la selección sea determinista. Ese desempate es una política del ejercicio; en un sistema real debe corresponder a una versión o prioridad de fuente definida. Al no encontrar coincidencia, devuelve `NULL` y la fila de decisión permanece en el resultado.

El [código completo](https://github.com/luckys/luisrc/blob/posts-series/examples/ml-features-temporales/join.py) ejecuta esta consulta y una variante de control que omite el filtro de disponibilidad:

```text
Decisión       Solo evento       Evento y disponibilidad
D1 · A 12:00   ID 3             ID 1
D2 · A 12:10   ID 4             ID 4
D3 · A 13:20   sin dato         sin dato
D4 · B 12:00   ID 5             ID 5
D5 · C 12:00   sin dato         sin dato
```

La consulta demuestra la selección en este conjunto, no que la feature sea causalmente segura. Si el valor ya incorpora una agregación con datos posteriores, o si `available_min` no refleja lo que veía el sistema online, las dos condiciones no bastan. Una corrección sobrescrita sin conservar su versión anterior tampoco puede recuperarse con una consulta: necesitamos historial y procedencia suficientes.

## Aplicar el criterio a un pipeline real

Antes de construir el dataset, define el instante exacto de predicción, la fuente de cada reloj, la política de valores ausentes y la ventana de antigüedad. Comprueba también cuándo están disponibles **las etiquetas**, que pueden llegar después de la predicción y requieren su propio corte de evaluación. La entrega sobre [etiquetas retrasadas](/posts/validacion-temporal-etiquetas-retrasadas) desarrolla esa diferencia.

La documentación de desarrollo de Feast indica que el filtro opcional `filter_by_created_timestamp=True` excluye registros creados después del corte, siempre que ese campo represente realmente la disponibilidad. También advierte de limitaciones de compatibilidad entre almacenes y de registros con fecha de creación nula. No hemos ejecutado Feast aquí: comprueba la documentación y el comportamiento de tu versión y backend con casos como estos antes de confiar en su configuración.

Reproduce la comparación desde la raíz del proyecto, con Python y SQLite de la biblioteca estándar:

```bash
python3 examples/ml-features-temporales/join.py
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/ml-features-temporales -v
node --test tests/ml-features-temporales.test.mjs
```

Las pruebas cubren una corrección tardía, un evento futuro, límites inclusivos, expiración, empate y entidades sin característica. El visor implementa el mismo criterio sobre los mismos datos, y su prueba comprueba los resultados de las cinco decisiones originales. No se ha entrenado un modelo ni medido cuánto afectaría esta fuga a su calidad.
