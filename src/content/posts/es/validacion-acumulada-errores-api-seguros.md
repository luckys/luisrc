---
id: P019-ACCUMULATED
title: 'Una API puede devolver varios errores sin revelar lo que recibió'
published: 2026-12-07T22:30:00Z
locale: es
translationKey: accumulated-validation-safe-api-errors
slug: validacion-acumulada-errores-api-seguros
draft: true
status: draft
level: avanzado
prerequisites: [P019]
description: 'Diseña una validación que acumula errores independientes, comprueba reglas dependientes y transforma fallos en respuestas HTTP útiles.'
author: 'Luis Ramírez Calle'
series: 'Diseño y tratamiento de errores'
tags: [api, validacion, errores, seguridad]
---

Un formulario envía una cantidad negativa, un precio que no es un número y un descuento negativo. Si la API devuelve solo el primer problema, el cliente tendrá que repetir el ciclo de envío y corrección para descubrir los demás. Si, para facilitar el diagnóstico, devuelve también todo el cuerpo recibido, puede exponer datos que no debía registrar ni mostrar.

La decisión no es elegir entre mensajes útiles y errores opacos. Podemos acumular los fallos que se pueden evaluar de forma independiente, comprobar después las reglas que dependen de varios campos y traducir el resultado a un contrato público. Los fallos inesperados necesitan otra respuesta: no sabemos si su mensaje contiene un valor privado, una consulta o una ruta interna.

## Qué puede validarse a la vez y qué necesita resultados previos

El ejemplo recibe un pedido con tres enteros: `quantity`, `unitPriceMinor` y `discountMinor`. Los importes se expresan en unidades menores, como céntimos; no intenta implementar impuestos ni reglas reales de una moneda.

| Campo | Regla local | Depende de otro campo |
| --- | --- | --- |
| `quantity` | Entero seguro entre 1 y 100 | No |
| `unitPriceMinor` | Entero seguro entre 0 y 1 000 000 | No |
| `discountMinor` | Entero seguro entre 0 y 100 000 000 | No |
| Descuento frente a subtotal | No supera `quantity × unitPriceMinor` | Sí, de los tres valores |

Un validador que devuelve al primer error desaprovecha las tres reglas locales. Uno que continúa ciegamente y multiplica un texto por una cantidad puede producir `NaN` o un diagnóstico engañoso. El flujo de este laboratorio separa ambas fases:

```text
bytes de la petición
   │  límite y JSON válido
   ▼
reglas por campo ──┬── errores independientes → respuesta 400
                   │
                   └── todos válidos y sin campos desconocidos
                            │
                            ▼
                     descuento ≤ subtotal ── no → respuesta 400
                            │ sí
                            ▼
                       calcular total → respuesta 200
```

La regla cruzada se ejecuta únicamente cuando no hay ningún error local ni campo desconocido. Es una política deliberadamente conservadora, no una obligación universal: si un campo desconocido no afecta a la regla cruzada, otra API podría evaluarla igualmente. Lo esencial es declarar de qué depende cada regla y no ejecutarla sobre entradas que incumplen sus precondiciones.

La multiplicación es segura **en este ejemplo** porque el máximo es `100 × 1 000 000 = 100 000 000`, muy por debajo del mayor entero seguro de JavaScript. En un dominio con límites mayores habría que comprobar también los resultados intermedios o usar una representación apropiada. La validación no convierte cadenas a números: `"500"` y `500` son entradas diferentes.

## Acumular errores sin reflejar valores

El núcleo recorre una lista de campos conocidos y añade un código por cada fallo local. Si el tipo es incorrecto, no prueba el rango de ese mismo campo:

```js
for (const [field, min, max] of fields) {
  const value = input[field];
  if (!Number.isSafeInteger(value)) {
    issues.push({ field, code: 'expected_integer' });
  } else if (value < min || value > max) {
    issues.push({ field, code: 'out_of_range' });
  }
}
```

`field` procede de la lista fija de la aplicación, no del nombre recibido. Si hay claves desconocidas, el laboratorio añade `unknown_fields` sin copiar sus nombres. Tampoco incluye el valor rechazado: hasta un supuesto nombre de campo podría contener datos privados. El cliente puede traducir los códigos y situar los errores en su formulario, siempre que ambos lados compartan y versionen ese contrato.

Si el cuerpo no es un objeto, el validador devuelve `expected_object` y no intenta leer sus campos. Si el JSON está mal formado, la frontera HTTP devuelve `invalid_json`: aún no hay objeto sobre el que ejecutar reglas. Es importante que la ausencia de errores dependientes no se interprete como prueba de que esos errores no existen; quizá no se pudieron evaluar.

## De resultado interno a Problem Details

Con los tres fallos del comienzo, el servidor responde con estado HTTP `400` y tipo `application/problem+json`. El cuerpo de este ejemplo tiene esta forma:

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "errors": [
    { "field": "quantity", "code": "out_of_range" },
    { "field": "unitPriceMinor", "code": "expected_integer" },
    { "field": "discountMinor", "code": "out_of_range" }
  ]
}
```

[Problem Details, RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html), define el formato común y permite extensiones. `errors`, sus códigos y `field` son el contrato particular de este ejemplo, no campos estandarizados para todas las APIs. `about:blank` identifica un problema sin semántica adicional a la del estado HTTP; una API real que quiera dar semántica interoperable a sus errores puede definir y documentar su propio tipo de problema y sus extensiones. El estado del cuerpo debe coincidir con el estado HTTP que se ha enviado.

Los errores inesperados no se convierten en `400`: el servidor responde `500` sin serializar el mensaje de la excepción. Un cliente puede corregir una entrada inválida, pero no puede corregir un fallo interno que desconoce. En producción, el equipo necesita observabilidad separada y controlada, con redacción de datos sensibles y un identificador de correlación cuando corresponda; este laboratorio no implementa registros ni trazas.

El límite de **4096 bytes** responde `413` cuando se supera. El servidor deja de acumular fragmentos, pero sigue leyendo hasta que termina la petición para poder enviar la respuesta. Esto acota el almacenamiento del cuerpo en este ejemplo; no limita por sí solo el tiempo de lectura, el número de conexiones ni el tráfico recibido. Tampoco valida autenticación, tipo de contenido ni codificación UTF-8 estricta. No es un servidor listo para producción.

## Observar y reproducir los casos

[Abre el visor de respuestas archivadas](/assets/interactive/validacion-acumulada/explorer.html) y compara los tres casos. El visor no envía información: muestra respuestas guardadas de peticiones reales al servidor local de ejemplo. En el caso del descuento, todos los campos son válidos individualmente y la segunda fase detecta que `1001 > 2 × 500`.

[Descarga el laboratorio completo](/assets/laboratorios/validacion-acumulada.zip). Desde la raíz de la extracción, con Node.js 22:

```bash
node --test examples/validacion-acumulada/validation.test.mjs
node examples/validacion-acumulada/run.mjs
```

Las pruebas comprueban acumulación, precondiciones, JSON inválido, límite de tamaño, resultado válido y una excepción inesperada que contiene un marcador privado. También comprueban que el marcador no aparece en la respuesta para los casos ejercitados. Esto no demuestra que cualquier camino futuro de la aplicación esté libre de filtraciones: hay que ampliar las pruebas cuando cambie la frontera.

`run.mjs` inicia el servidor en `127.0.0.1` con un puerto asignado por el sistema y guarda los resultados en `public/assets/interactive/validacion-acumulada/results.json` relativo a la raíz del proyecto. Si se usa el ZIP aislado, crea antes ese directorio o ejecuta únicamente las pruebas; el ZIP contiene el código del laboratorio, no el árbol de recursos del blog.

Para seguir, compara este contrato con [la distinción entre fallos de dominio y técnicos](/posts/errores-dominio-fallos-tecnicos-causas). Prueba a añadir una regla entre campos y escribe primero un caso en el que una de sus precondiciones falle: así podrás comprobar que no se fabrica un error cruzado a partir de datos inválidos.

Fuentes: [RFC 9457, Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html) y [RFC 9110, semántica HTTP y estado 413](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.14). Consultadas el 22 de diciembre de 2026.
