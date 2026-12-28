---
id: P083
title: 'Experimentos A/B: separar tamaño del efecto, incertidumbre y p-value'
published: 2026-10-18T00:07:00Z
locale: es
translationKey: math-ab-tests-p-values
slug: experimentos-ab-p-value-efecto-potencia
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P082]
description: 'Un experimento exacto pequeño para entender hipótesis nula, p-value, potencia y por qué no basta con cruzar un umbral.'
author: 'Luis Ramírez Calle'
series: 'Matemáticas y estadística para ingeniería de software'
tags: [matematicas, estadistica, experimentacion, ab-testing]
---

La variante B tiene una media mejor y un p-value superior a 0,05. Una persona concluye que no mejora nada; otra que hay que seguir recogiendo datos hasta que el número baje. Ninguna conclusión se desprende automáticamente del resultado.

Después de [estimar incertidumbre desde muestras](/posts/inferencia-bootstrap-intervalos-confianza), necesitamos relacionar el diseño del experimento, el efecto que queremos detectar y la pregunta que realmente responde un test.

## El diseño precede a la fórmula

Definimos una métrica, una unidad de asignación y una regla para comparar grupos. Si una persona visita varias veces el producto, asignar variante por petición puede mezclar tratamientos y generar dependencia. A veces la unidad adecuada será usuario o grupo.

La asignación aleatoria permite razonar sobre comparaciones bajo un diseño controlado. No repara por sí sola errores de instrumentación, pérdidas diferenciales de observaciones o interferencia entre unidades.

Nuestro laboratorio utiliza seis puntuaciones ficticias: A recibe `[1, 2, 3]` y B `[4, 5, 6]`. Mayor puntuación sería mejor. Las medias son 2 y 5; la diferencia observada **B−A es 3**. La escala es inventada, no una métrica de usuarios reales.

## La hipótesis nula define qué etiquetas podemos intercambiar

Para este experimento de asignación, consideramos la hipótesis de que cambiar la variante no altera el resultado de ninguna unidad. Bajo esa nula y una asignación uniforme de tres unidades a cada grupo, podemos enumerar todas las asignaciones posibles.

Hay $\binom{6}{3}=20$. En cada una calculamos la diferencia de medias. Nuestro **test statistic** es esa diferencia, y definimos «tan extremo» utilizando su valor absoluto para una comparación bilateral.

No estamos suponiendo simplemente que cualquier colección de datos observacionales puede permutarse. La validez depende de la asignación o de los supuestos de intercambiabilidad bajo la nula.

<img src="/assets/visuals/math-series/P083.svg" alt="Un diseño fija la asignación y la métrica; con seis observaciones hay veinte asignaciones de grupos y dos diferencias tan extremas como la observada, dando p-value cero coma uno." width="594" height="982" loading="lazy" style="width:100%;height:auto" />

[Ampliar el diagrama](/assets/visuals/math-series/P083.svg).

## El p-value calcula un resultado condicionado, no la probabilidad de la nula

Dos de las veinte asignaciones producen una diferencia de magnitud al menos 3. El **p-value** bilateral de este procedimiento exacto es **0,1**.

Archivo: `mathematics-statistics/foundations.py`, cálculo final de `permutation_mean`.

```python
    threshold = abs(observed)
    extreme = sum(abs(value) >= threshold or math.isclose(
        abs(value), threshold, rel_tol=1e-12, abs_tol=0.0
    ) for value in statistics)
    return dict(effect=observed, p_value=extreme/len(statistics), assignments=len(statistics), statistics=statistics)
```

El módulo contiene la enumeración completa, importa `math` y rechaza observaciones o diferencias no finitas. El límite de dieciséis observaciones evita presentarla como algoritmo escalable. La tolerancia relativa trata diferencias muy próximas al umbral como empates; es una decisión numérica que puede incluir valores próximos, no una prueba de igualdad matemática exacta.

## Cambiar de unidad no debería cambiar el resultado del contraste

Si multiplicamos todas las puntuaciones por una constante positiva, también se multiplican la diferencia observada y las diferencias de todas las asignaciones. En aritmética exacta, el orden por magnitud no cambia: el efecto pasa de 3 a 30 al multiplicar por diez, pero siguen siendo dos asignaciones extremas de veinte.

Una prueba reveló que la primera versión del laboratorio restaba una tolerancia **absoluta** de `1e-12` al umbral. Al multiplicar las puntuaciones por `1e-15`, ese margen era mayor que todas las diferencias y el programa devolvía p = 1 en vez de 0,1. Sustituimos esa regla por una comparación relativa y añadimos pruebas con escalas `1e-15`, `10` y `1e12`, además de intercambiar los grupos y rechazar `NaN` e infinitos.

Esto corrige los casos comprobados; no garantiza invariancia para cualquier `float`, donde aún puede haber redondeo o desbordamiento. La enumeración de asignaciones es exhaustiva para este ejemplo, pero las operaciones sobre sus valores siguen siendo numéricas. El resultado A/B de la captura histórica coincide con el actual y no se ha sobrescrito.

El 0,1 describe cuán frecuente sería una diferencia así de extrema bajo el procedimiento y la nula. No significa «10 % de probabilidad de que no haya efecto», «90 % de que B gane» ni «el efecto tiene una magnitud de 0,1».

La [declaración de la ASA](https://www.amstat.org/asa/files/pdfs/p-valuestatement.pdf) advierte contra reducir el razonamiento a cruzar un umbral. Conviene comunicar efecto en sus unidades, incertidumbre y limitaciones del diseño, no solo un semáforo.

## Potencia y tamaño muestral dependen del efecto que importa

Un **type I error** rechaza la nula cuando es cierta. Un **type II error** no la rechaza bajo una alternativa concreta. La **power**, potencia, es la probabilidad de rechazar bajo esa alternativa, no la probabilidad de que una hipótesis sea verdadera.

Planificar tamaño muestral exige elegir un efecto mínimo relevante, variabilidad esperada, nivel de error y potencia deseada, además del diseño. No existe un «n suficiente» independiente de esos elementos.

Con seis unidades, que una diferencia observada sea grande no implica un p-value pequeño. Tampoco un resultado no significativo demuestra equivalencia: para sostener que dos opciones difieren menos que un margen habría que diseñar esa pregunta explícitamente.

## Mirar muchas veces también modifica el procedimiento

Si probamos muchas métricas y comunicamos solo la que cruza 0,05, hemos seleccionado una excepción. El mismo problema aparece al detener un test fijo justo en la primera lectura favorable.

Predefine métricas, duración o reglas de parada. Si necesitas observar continuamente, utiliza un diseño secuencial apropiado. Para múltiples comparaciones, el ajuste depende del objetivo de control de errores. No implementamos aquí esos procedimientos ni simulamos su potencia. Puedes explorar el efecto de las miradas repetidas en [la simulación interactiva](/posts/experimentos-ab-miradas-repetidas-simulacion).

## Código del artículo

Consulta los [archivos y pruebas de este post](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/p083/README.md). Clona el repositorio y ejecuta los comandos del artículo desde este paquete:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/mathematics-statistics
```

## Garantías y límites

[El laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/mathematics-statistics/foundations.py) enumera las veinte asignaciones y verifica efecto y p-value conocidos. No es un cálculo de tamaño muestral, un test de producción o una estimación causal válida para cualquier dato recogido sin aleatorización.

Desde `packages/mathematics-statistics`, `python3 -m unittest discover -s tests -v` ejecutó 23 pruebas, incluidas las comprobaciones de escala. No prueban el comportamiento numérico de todas las entradas posibles.

La [API de permutaciones de SciPy](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.permutation_test.html) distingue tipos de permutación y alternativas. Elegir una función no sustituye decidir qué aleatorización refleja tu experimento.

## Ejercicio: el mismo efecto en otra escala

Multiplica todas las puntuaciones por diez y después por `1e-15`. Comprueba qué ocurre con la diferencia y el p-value en cada escala. Después plantea dos diferencias casi empatadas y explica por qué una tolerancia relativa puede contarlas como empate aunque no sean matemáticamente idénticas.

En la siguiente entrega veremos [cómo afectan las comparaciones múltiples al error familiar](/posts/comparaciones-multiples-bonferroni-error-familiar). Después seguiremos con [cómo puntuar predicciones probabilísticas](/posts/entropia-cross-entropy-kl-logits).

## Referencias

- [ASA: principios sobre p-values](https://www.amstat.org/asa/files/pdfs/p-valuestatement.pdf).
- [SciPy: permutation_test](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.permutation_test.html).

Fuentes consultadas el 18 de octubre de 2026. Experimento sintético exacto, sin usuarios reales.
