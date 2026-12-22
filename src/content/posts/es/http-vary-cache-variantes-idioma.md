---
id: P008-VARY
title: 'Una misma URL, dos idiomas: por qué Vary importa a una caché HTTP'
published: 2026-12-06T15:45:00Z
locale: es
translationKey: http-vary-cache-language-variants
slug: http-vary-cache-variantes-idioma
draft: true
status: draft
level: intermedio
prerequisites: [P008]
description: 'Reproduce una variante de idioma equivocada y compara claves de caché y revalidación con ETags separados.'
author: 'Luis Ramírez Calle'
series: 'Computación, sistemas y redes'
tags: [http, cache, redes, rendimiento]
---

Una persona solicita la versión inglesa de una página, pero recibe texto en español. La URL es la misma y la respuesta almacenada todavía es fresca. El problema puede estar en la selección de la variante: una caché que solo considera la URL ha reutilizado una respuesta que el origen generó para otra cabecera.

La [entrega anterior sobre HTTP y ETag](/posts/http-semantica-versiones-etag-cache) muestra una secuencia `200 → 304 → 200` para una sola representación. Ahora añadimos dos idiomas y seguimos tanto la selección de la copia como el validador de cada variante.

## El contrato del origen

Un servidor HTTP local devuelve `Hola` para `Accept-Language: es` y `Hello` para `Accept-Language: en`. Ambas respuestas incluyen:

```http
Cache-Control: public, max-age=60
Vary: Accept-Language
ETag: "es-1" o "en-1", según la variante
```

La línea de `ETag` anterior expresa dos valores alternativos; no es una cabecera literal del servidor. `Vary` indica que la selección depende de `Accept-Language`. La [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html#section-4.1) especifica cómo una caché debe considerar los campos de petición indicados al seleccionar una respuesta almacenada.

```text
GET /greeting + es ──→ variante es: Hola  + ETag "es-1"
GET /greeting + en ──→ variante en: Hello + ETag "en-1"
            misma URL ≠ necesariamente misma representación
```

## Reproducir el error y la alternativa

El [laboratorio](/assets/laboratorios/http-vary-idioma.zip) conecta un origen HTTP real en loopback con dos cachés didácticas en memoria. Ambas usan el mismo reloj simulado para no depender de una espera de 60 segundos. La primera ignora deliberadamente el idioma; la segunda lo incorpora a la clave para este contrato restringido.

| Paso | Clave que ignora idioma | Clave con idioma |
| --- | --- | --- |
| Solicitar `es` | Origen `200`: `Hola` | Origen `200`: `Hola` |
| Solicitar `en` mientras la copia es fresca | Caché devuelve **`Hola`** sin consultar el origen | Origen `200`: `Hello` |
| Revalidar cada variante después | No se prueba | Origen `304`; conserva `Hola` o `Hello` según el idioma |

<iframe src="/assets/interactive/http-vary-idioma/explorer.html" title="Variantes de idioma al ignorar o respetar la clave de caché" loading="lazy" width="100%" height="400" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/http-vary-idioma/explorer.html). Muestra resultados guardados, sin enviar peticiones desde el navegador.

La prueba comprueba que la segunda caché envía `If-None-Match: "es-1"` al revalidar español y `"en-1"` al revalidar inglés. En cada `304`, el origen no envía cuerpo y la caché conserva el cuerpo de la variante que ya tenía. La caché defectuosa no llega a pedir inglés al origen mientras su entrada es fresca.

## Qué simplifica el laboratorio

La caché solo entiende un origen, `GET /greeting`, dos valores exactos de idioma, un `Vary` fijo y un reloj proporcionado por la prueba. No implementa cálculo completo de `Age`, normalización de cabeceras, negociación general de idiomas, `Vary: *`, concurrencia ni todas las reglas para actualizar metadatos de un `304`. No es una caché HTTP para producción.

En una caché real, la clave incluye el método y destino según sus reglas y la selección considera las cabeceras indicadas por `Vary`, con las comparaciones y normalizaciones permitidas. Muchos valores distintos de `Accept-Language` pueden multiplicar variantes; normalizarlos en un proxy exige mantener coherencia con lo que usa el origen. Reducir variantes incorrectamente puede volver a servir contenido equivocado.

Para contenido personalizado, separar idiomas tampoco basta: define las directivas de almacenamiento y el aislamiento apropiados. `Vary` no es una autorización y no convierte por sí solo una respuesta privada en segura para una caché compartida. Los ETags del ejemplo son etiquetas fijas de datos ficticios; no demuestran integridad ni control de acceso.

## Reproducir

Con Python 3 y permisos para escuchar en loopback:

```bash
python3 examples/http-vary-idioma/run.py
python3 -m unittest discover -s examples/http-vary-idioma -v
```

La prueba comprueba las respuestas, las consultas al origen y los dos validadores. No mide rendimiento ni prueba un navegador, CDN, TLS o una caché compartida real.

**Ejercicio:** cambia la secuencia para solicitar inglés antes que español. Comprueba que la caché defectuosa devuelve `Hello` para ambas peticiones y que la que separa variantes conserva una respuesta por idioma. Después explica por qué esas pruebas no bastan para declarar una implementación de caché conforme con la RFC.

## Referencias

Consultadas el 21 de diciembre de 2026: [RFC 9111: selección de respuestas con `Vary`](https://www.rfc-editor.org/rfc/rfc9111.html#section-4.1), [RFC 9110: campo `Vary`](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5) y [RFC 9111: validación](https://www.rfc-editor.org/rfc/rfc9111.html#section-4.3).
