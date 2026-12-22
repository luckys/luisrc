---
id: P002-ALLOCATION
title: 'Repartir céntimos sin perder dinero: el resto también es una decisión de negocio'
published: 2026-12-06T16:30:00Z
locale: es
translationKey: money-allocation-largest-remainder
slug: dinero-reparto-restos-unidades-menores
draft: true
status: draft
level: intermedio
prerequisites: [P002]
description: 'Distribuye unidades enteras por pesos, conserva la suma y analiza la política de desempate y sus límites.'
author: 'Luis Ramírez Calle'
series: 'Computación, sistemas y redes'
tags: [dinero, algoritmos, backend, tipos]
---

Un sistema tiene que repartir 100 céntimos entre tres destinatarios con el mismo peso. Si redondea cada cuota a 33 céntimos, falta uno. Si redondea todas hacia arriba, entrega 102. Representar el importe como entero evita parte de los errores de coma flotante, pero no decide a quién pertenece el resto.

La entrega sobre [representación de valores](/posts/bits-floats-unicode-fechas-representacion) introduce unidades menores y la de [dinero y tipos](/posts/dinero-tipos-validacion-typescript) plantea este reparto como ejercicio. Aquí definimos y probamos una política concreta: **restos mayores**, con desempate por orden de entrada. Es una herramienta para razonar sobre invariantes, no una recomendación fiscal o contable.

## El contrato antes de la división

El ejemplo acepta un total entero no negativo en una sola unidad y una lista ordenada de destinatarios con identificadores únicos y pesos enteros no negativos; al menos un peso debe ser positivo. Devuelve una cantidad entera no negativa para cada destinatario y exige que la suma coincida exactamente con el total.

Para 100 unidades y tres pesos iguales:

```text
cuotas exactas: 100/3   100/3   100/3
parte entera:      33      33      33  → asignadas: 99
restante:                                      1
empate por orden:  +1       0       0
resultado:         34      33      33  → suma: 100
```

Con un importe menor que el número de destinatarios, algunos reciben cero. Eso es inevitable si no admitimos fracciones de la unidad elegida; si el negocio exige otro resultado, hay que cambiar el contrato, no ocultar el resto.

## Una política de restos mayores

Para total `T`, peso `wᵢ` y suma de pesos `W`, la cuota racional es `T × wᵢ / W`. Primero asignamos su parte entera inferior. Después entregamos las unidades restantes a quienes tengan mayores restos de la división entera. Si dos restos son iguales, se prioriza el orden de entrada.

Con 101 unidades y pesos `2, 3, 5`, los cocientes y restos son `20 resto 2`, `30 resto 3` y `50 resto 5`, todos con divisor 10. Falta una unidad, que va al tercer destinatario: **20, 30, 51**. No hemos calculado los restos con floats.

<iframe src="/assets/interactive/reparto-unidades/explorer.html" title="Reparto de unidades enteras entre tres destinatarios" loading="lazy" width="100%" height="410" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/reparto-unidades/explorer.html). Cambia el total para ver la política con tres pesos iguales; calcula en el navegador y no procesa datos personales.

El [código del modelo](/assets/interactive/reparto-unidades/model.mjs) utiliza `BigInt` para multiplicación, división y resto. El orden de desempate se conserva explícitamente. Una función genérica que ordene por nombre, o cuyo orden de entrada cambie entre ejecuciones, puede asignar el céntimo a otra persona aunque conserve la suma.

El procedimiento es análogo al método de restos mayores usado históricamente para repartir escaños, descrito por la [oficina del censo de Estados Unidos](https://www.census.gov/about/history/historical-censuses-and-surveys/census-programs-surveys/decennial-census/methods.html). Esa analogía matemática no determina qué política debe aplicar un contrato financiero.

## Lo que garantiza y lo que deja abierto

Para las entradas admitidas, la implementación conserva el total y asigna a cada destinatario la parte entera inferior de su cuota o, si tiene resto, una unidad adicional. Las pruebas recorren 100 totales para una combinación de pesos, además de casos de empate, cero e inputs inválidos. Es evidencia sobre esos casos, no una prueba formal de todas las entradas posibles.

El desempate fijo favorece sistemáticamente a los primeros cuando se repite el mismo reparto. Una rotación registrada o una regla contractual diferente puede ser más apropiada; ambas necesitan definir persistencia, auditoría y repetición. No cambies el orden entre un intento y su reintento si esperas el mismo resultado.

El método tampoco decide moneda, escala, impuestos, comisiones, devoluciones, importes negativos ni límites legales. Redondear impuestos por línea y redondearlos sobre el total pueden producir resultados distintos. Si hay correcciones o reembolsos, define si deben invertir el reparto original o calcular otro: volver a repartir con pesos nuevos no necesariamente revierte la operación anterior.

## Reproducir

Con Node.js 22, desde la raíz del blog:

```bash
node --test tests/reparto-unidades.test.mjs
```

Las cuatro pruebas cubren suma, cuota inferior o superior, pesos desiguales, empates y validación. No implementan un libro contable ni acceso concurrente; una aplicación debe registrar importes, moneda, participantes y política en la misma operación durable que corresponda a su diseño.

**Ejercicio:** reparte 7 unidades con pesos `2, 3, 5` y calcula primero cocientes y restos a mano. Añade una prueba de suma y otra que compruebe que repetir el mismo total, pesos y orden produce la misma asignación. Después invierte el orden de dos destinatarios empatados y explica por qué puede cambiar el destinatario del resto.

## Referencias

Consultadas el 21 de diciembre de 2026: [US Census Bureau: métodos de reparto](https://www.census.gov/about/history/historical-censuses-and-surveys/census-programs-surveys/decennial-census/methods.html) y [ECMAScript: tipo BigInt](https://tc39.es/ecma262/multipage/ecmascript-data-types-and-values.html#sec-ecmascript-language-types-bigint-type).
