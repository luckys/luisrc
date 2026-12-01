---
id: MATH-AB-PEEKING
title: 'Mirar un experimento A/B varias veces: qué cambia en las falsas alarmas'
published: 2026-10-18T00:07:30Z
locale: es
translationKey: math-ab-repeated-looks-simulation
slug: experimentos-ab-miradas-repetidas-simulacion
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P083]
description: 'Simula experimentos A/B con y sin efecto para observar cómo cambia la frecuencia de rechazo al revisar repetidamente sin ajustar el procedimiento.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: ['estadistica', 'ab-testing', 'simulacion', 'p-value', 'experimentacion']
---

Un experimento A/B lleva unos días en marcha. El resultado aún no es concluyente, pero alguien propone revisarlo cada mañana y detenerlo en cuanto el `p-value` baje de 0,05. Parece una forma de decidir antes; también cambia la probabilidad de encontrar una señal por azar.

En [experimentos A/B, efecto y potencia](/posts/experimentos-ab-p-value-efecto-potencia) explicamos esa advertencia sin simularla. Ahora compararemos las dos reglas con datos ficticios. El resultado no es una receta para detener experimentos reales: sirve para entender por qué la regla de parada forma parte del diseño.

## Dos reglas sobre los mismos datos

Imagina que cada grupo acaba con 1.000 observaciones binarias: activación sí o no. Comparamos:

1. **Solo al final:** hacemos un contraste cuando cada grupo alcanza 1.000 observaciones.
2. **Cualquier revisión:** hacemos diez contrastes, uno después de cada 100 observaciones por grupo, y contamos un rechazo si alguno da `p < 0,05`.

Para poder comparar las reglas sobre las mismas trayectorias, la simulación genera todos los datos incluso si ya apareció una señal. Después pregunta si hubo algún rechazo y si el análisis final rechazó. No estamos midiendo cuánto tiempo o cuánta muestra se ahorraría al detenerse.

## Qué estamos simulando

Repetimos 1.000 experimentos sintéticos. En el primer escenario A y B tienen la misma probabilidad real de activación: **20 %**. Por construcción no hay diferencia entre grupos, así que los rechazos son falsas alarmas respecto a esa hipótesis.

Cada revisión usa un contraste bilateral aproximado de dos proporciones, con varianza agrupada bajo la hipótesis nula. Para grupos del mismo tamaño $n$:

$$
\hat p = \frac{x_A+x_B}{2n},\qquad
z = \frac{\hat p_B-\hat p_A}{\sqrt{\hat p(1-\hat p)\,2/n}}
$$

Convertimos $|z|$ a un p-value bilateral mediante una aproximación de la normal. Cuando ambos grupos solo contienen ceros o solo unos, el denominador es cero y este ejemplo devuelve `1` en lugar de dividir. La aproximación tiene condiciones; no sustituye elegir un contraste adecuado para cualquier muestra. [NIST: contraste de dos proporciones](https://www.itl.nist.gov/div898/handbook/prc/section3/prc33.htm).

El [código del laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/ab-peeking-simulation/model.mjs) calcula el rechazo en cada revisión:

```js
const rejected = pValue(a, b, look * batch) < alpha
if (rejected) ever = true
if (look === looks && rejected) finalReject++
```

La función completa valida los parámetros, genera resultados Bernoulli con semilla fija y cuenta los experimentos. El generador se usa para reproducir el ejemplo, no para asignar personas a variantes en producción.

## Una ejecución con la nula verdadera

Con semilla `324508639`, diez revisiones y 1.000 experimentos:

| Regla | Experimentos que rechazan | Proporción observada |
| --- | ---: | ---: |
| Una revisión al final | 60 de 1.000 | 6,0 % |
| Rechazar si alguna de las diez revisiones cruza el umbral | 194 de 1.000 | 19,4 % |

El 19,4 % no es una constante universal para «mirar diez veces». Depende de los momentos de revisión, el contraste, el tamaño, la tasa de partida y la regla de parada. Las revisiones comparten datos, por lo que tampoco son diez experimentos independientes.

El 6,0 % de esta ejecución no demuestra que el nivel teórico sea exactamente ese: 1.000 repeticiones son una muestra Monte Carlo y tienen variación. El contraste también usa una aproximación. Cambiar la semilla o ejecutar más simulaciones puede cambiar los recuentos.

## Prueba otros escenarios

El visor mantiene la muestra final en 1.000 observaciones por grupo al cambiar entre una, cinco o diez revisiones. También permite cambiar la probabilidad real de B. No envía datos a un servidor ni ejecuta un experimento con usuarios.

<iframe src="/assets/interactive/ab-peeking/explorer.html" title="Simulador de revisiones repetidas en experimentos A/B" loading="lazy" width="100%" height="1060" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir el simulador en una página completa](/assets/interactive/ab-peeking/explorer.html).

Cuando eliges una sola revisión, ambas reglas coinciden. Si B pasa a 25 % mientras A sigue en 20 %, sí existe un efecto en la simulación. Con los parámetros originales obtuvimos 747 rechazos al final y 825 en alguna revisión. Pero **no es una comparación justa de potencia entre dos pruebas con el mismo error tipo I**: la regla de varias miradas no está ajustada y también produjo más falsas alarmas bajo la nula.

## Qué hacer con esta información

Definir de antemano una muestra o duración y analizar con la regla acordada es una opción. Si el producto necesita revisiones intermedias, existen diseños secuenciales que ajustan la regla de decisión; deben seleccionarse y aplicarse según el diseño, no improvisarse después de ver los datos.

Tampoco hay que confundir la parada por una señal estadística con una intervención operativa urgente: un aumento de errores puede justificar pausar una variante para proteger a las personas usuarias. Las reglas de seguridad y el análisis principal deben quedar definidos y documentados.

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ab-peeking-simulation) incluye el modelo, la semilla, los resultados y pruebas de cálculo y navegador. No contempla clusters, asignación real, pérdida de datos, varias métricas ni una prueba secuencial calibrada. Los resultados son sintéticos y no autorizan conclusiones sobre un producto.

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/ab-peeking-simulation
node --test model.test.mjs
```

## Referencias

- [NIST: contraste de dos proporciones](https://www.itl.nist.gov/div898/handbook/prc/section3/prc33.htm).
- [American Statistical Association: declaración sobre p-values](https://www.amstat.org/asa/files/pdfs/p-valuestatement.pdf).
- [Johari, Pekelis y Walsh: Always Valid Inference](https://arxiv.org/abs/1512.04922).
