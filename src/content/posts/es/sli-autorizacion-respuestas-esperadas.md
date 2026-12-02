---
id: SLO-AUTH-RESPONSES
title: 'Un 403 puede ser correcto: cómo contar respuestas de autorización en un SLI'
published: 2026-10-24T08:15:00Z
locale: es
translationKey: slo-authorization-expected-responses
slug: sli-autorizacion-respuestas-esperadas
draft: true
status: draft
level: intermedio
prerequisites: [P060]
description: 'Compara respuestas 200 y 403 con el acceso esperado para entender por qué el status por sí solo no define un resultado bueno.'
author: 'Luis Ramírez Calle'
series: 'Fiabilidad medible: de los SLI a las alertas de presupuesto'
tags: [sre, sli, slo, autorizacion, fiabilidad]
---

Un panel cuenta como fallo cada respuesta 403. El servicio parece menos disponible cuando bloquea solicitudes que debía rechazar. Otro panel cuenta todos los 403 como correctos y oculta que algunas personas con permiso no pueden acceder.

El status no contiene por sí solo la respuesta a «¿debía esta persona poder abrir el informe?». En [la definición del SLI](/posts/sli-disponibilidad-latencia-eventos-elegibles) dejamos esta decisión como ejercicio. Vamos a resolverla para un contrato ficticio, sin convertir un indicador de fiabilidad en una prueba de seguridad.

## Primero definimos la pregunta

Imagina un endpoint que consulta informes existentes. En este ejemplo, una solicitud de usuario bien formada es **elegible** tanto si tiene permiso como si no. El contrato de prueba espera:

- **Acceso permitido:** un 200 con un cuerpo válido para ese informe.
- **Acceso denegado:** un 403 con el cuerpo de error válido.

Esta es una decisión didáctica. Otro servicio puede usar una política distinta, como responder 404 para no revelar la existencia de un recurso. Tendría que documentarla y evaluarla según sus propios requisitos. Aquí no modelamos autenticación, permisos parciales, recursos inexistentes ni ese contrato alternativo.

## El mismo status puede significar cosas distintas

Las cuatro observaciones siguientes son ficticias y elegibles. La columna «acceso esperado» procede de un **oráculo del fixture**, no de la respuesta que estamos evaluando.

| Acceso esperado | Respuesta | Cuerpo válido | Clasificación del ejemplo |
| --- | ---: | --- | --- |
| Permitido | 200 | Sí | Buena |
| Denegado | 403 | Sí | Buena |
| Permitido | 403 | Sí | Mala: rechazo inesperado |
| Denegado | 200 | Sí | Mala: respuesta 200 inesperada |

Con esta muestra hay **2 respuestas buenas de 4**, un SLI ilustrativo del 50 %. El 200 inesperado también se cuenta por separado como señal para investigar una posible concesión indebida. El status por sí solo no demuestra qué datos se entregaron ni sustituye una investigación de seguridad.

Si el 403 esperado tiene un cuerpo inválido, el fixture lo cuenta como malo. Un timeout también es malo. En cambio, un conjunto sin observaciones no produce un 100 %: el laboratorio devuelve `null` porque no hay denominador.

## Prueba combinaciones

El visor modifica una única observación ficticia. Cambia el acceso esperado, el status y la validez declarada del cuerpo para ver cómo aplica el contrato de este ejemplo.

<iframe src="/assets/interactive/sli-authorization/explorer.html" title="Explorador de respuestas esperadas de autorización" loading="lazy" width="100%" height="570" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir el visor en una página completa](/assets/interactive/sli-authorization/explorer.html).

El control de validez representa el resultado de una comprobación externa al visor. No introduce credenciales ni consulta una API; las opciones son solo datos locales de prueba.

## De la regla al código

La función completa está en [model.mjs](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/sli-authorization/model.mjs). Este es su núcleo después de validar los valores admitidos:

```js
const expectedStatus = expectedAccess === 'allow' ? 200 : 403
return {
  good: status === expectedStatus && bodyValid,
  unexpectedGrant: expectedAccess === 'deny' && status === 200,
}
```

La señal `unexpectedGrant` marca una respuesta 200 que contradice la expectativa del fixture, aunque el cuerpo no sea válido. No afirma que haya ocurrido una filtración. En una aplicación real la política y la verificación de los datos necesitan un diseño y pruebas propios.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/sli-authorization
node --test model.test.mjs
```

Las pruebas cubren respuestas esperadas e inesperadas, cuerpo inválido, timeout y conjunto vacío. El laboratorio solo acepta los status usados en esta explicación; rechaza otros en vez de asignarles un significado silenciosamente. No mide duración ni implementa la clasificación general del artículo anterior.

## De dónde sale la expectativa importa

En un test controlado podemos preparar una identidad y un recurso con permisos conocidos. En tráfico real, determinar si una respuesta fue correcta puede ser mucho más difícil: la política puede cambiar, depender del recurso o basarse en información que el sistema de métricas no debe conservar.

Si deducimos que «se esperaba denegar» solo porque el servidor respondió 403, el indicador se vuelve circular. También hay que decidir qué hacer cuando **no conocemos** el acceso esperado. No deberíamos convertir esa incertidumbre automáticamente en éxito ni en fallo sin documentar el efecto en el denominador.

Separar estos resultados en métricas útiles no obliga a incluir identificadores personales o detalles del informe como etiquetas. Para vigilar respuestas sospechosas hacen falta controles y procedimientos de seguridad adecuados, además de un SLI de experiencia. La [guía de Google sobre SLO](https://sre.google/workbook/implementing-slos/) propone definir qué eventos son buenos y dónde se observan antes de automatizar decisiones.

Como ejercicio, amplía el contrato ficticio para una política que responde 404 cuando se deniega el acceso. Escribe primero qué resultado esperarías para una persona autorizada, otra no autorizada y un recurso realmente inexistente. Indica también cómo tratarías un caso cuya expectativa no puedas establecer.

## Referencias

- [Google SRE Workbook: implementar SLO](https://sre.google/workbook/implementing-slos/).
- [Google SRE Workbook: política de presupuesto de error](https://sre.google/workbook/error-budget-policy/).
