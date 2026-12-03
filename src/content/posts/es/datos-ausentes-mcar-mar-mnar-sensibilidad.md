---
id: ML-MISSING-SENSITIVITY
title: 'Datos ausentes: qué podemos saber y qué estamos suponiendo'
published: 2026-10-18T01:01:30Z
locale: es
translationKey: ml-missing-data-sensitivity
slug: datos-ausentes-mcar-mar-mnar-sensibilidad
draft: true
status: draft
math: true
level: intermedio
prerequisites: [P087]
description: 'Aprende a investigar datos ausentes, distinguir MCAR, MAR y MNAR y evaluar cómo cambian las conclusiones bajo distintos escenarios.'
author: 'Luis Ramírez Calle'
series: 'Machine Learning clásico: de los datos a una evaluación fiable'
tags: [machine-learning, datos, estadistica, python]
---

Un informe indica que la satisfacción media de los clientes es de 45 puntos sobre 100. La cifra parece precisa, pero solo ha respondido la mitad de las personas. ¿Y si quienes no contestaron tuvieron una experiencia distinta?

En [la introducción a EDA](/posts/eda-numpy-pandas-calidad-datos) comprobamos cuántos valores faltan y en qué grupos. Ahora iremos un paso más allá: veremos por qué una tabla sin huecos no siempre cuenta mejor la historia y cómo expresar la incertidumbre sin fingir que conocemos lo que no se registró.

## El mismo fichero puede esconder historias distintas

Imagina doce encuestas, seis por cada centro. Los valores visibles son los mismos en ambos escenarios; `?` indica una respuesta ausente:

```text
                  Valores visibles          Valores ausentes
Centro A          20, 30, 40                ?, ?, ?
Centro B          50, 60, 70                ?, ?, ?
```

La media de las seis respuestas observadas es **45**. En cada centro faltan tres de seis respuestas. Por tanto, contar los nulos no nos dice si las respuestas ausentes serían altas o bajas.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/missing-data-sensitivity) construye dos versiones completas y después oculta las mismas seis respuestas:

| Escenario sintético | Cada valor oculto | Media observada | Media real de las 12 respuestas |
| --- | ---: | ---: | ---: |
| A | 20 | 45 | 32,5 |
| B | 80 | 45 | 62,5 |

Ambos generan exactamente la misma tabla visible. Solo sabemos que la media completa cambia porque **nosotros inventamos los valores ocultos**. En un fichero real no podemos consultar esa columna secreta.

<iframe src="/assets/visuals/missing-data-sensitivity/" title="Explorar escenarios de datos ausentes" loading="lazy" width="100%" height="960" style="border:0;border-radius:12px"></iframe>

[Abre el gráfico interactivo](/assets/visuals/missing-data-sensitivity/) y cambia el valor que suponemos para las seis respuestas ausentes. La media observada permanece fija, mientras que la media completa simulada cambia. No estamos estimando el valor real de esas respuestas: estamos explorando cómo afectarían diferentes hipótesis a la conclusión.

## Completar la tabla no recupera automáticamente las respuestas

Si sustituimos los seis huecos por la media observada, 45, la nueva media también será 45. Es una propiedad de esa operación: hemos añadido seis copias de la media que ya teníamos. No es una comprobación independiente de que 45 sea la media real.

Además, repetir un mismo valor reduce la variabilidad aparente de los datos completados. Una media o mediana por grupo puede reflejar diferencias observadas entre centros, pero sigue suponiendo que los valores disponibles nos sirven para rellenar los que faltan. En el ejemplo, las medias visibles de A y B son 30 y 60; tampoco sabemos si representan a quienes no respondieron.

Esto no significa que la imputación sea inútil. Para una **feature** necesaria al predecir, una estrategia sencilla puede ser práctica si se ajusta correctamente, se evalúa frente a alternativas y sus limitaciones son aceptables. El objetivo puede ser predecir bien con datos incompletos, que no es exactamente lo mismo que reconstruir fielmente la distribución o estimar una media poblacional.

## Tres nombres para hablar del mecanismo

La clasificación **MCAR**, **MAR** y **MNAR** describe supuestos sobre cómo aparecen los datos ausentes. Para fijar ideas, pensemos en una respuesta $Y$ que puede faltar y una variable $X$ que sí observamos, como el centro. Los ejemplos son hipótesis sobre procesos de captura, no diagnósticos que podamos leer directamente de un CSV.

### MCAR: la ausencia no depende de los valores

En **Missing Completely At Random**, la probabilidad de que falte una respuesta no depende de los valores observados ni de los ausentes relevantes para el análisis. Por ejemplo, podría ocurrir si un fallo independiente destruye una muestra aleatoria de formularios, sin relación con el centro ni con la satisfacción.

Incluso bajo esta hipótesis, eliminar filas reduce el tamaño de muestra y puede aumentar la incertidumbre. La igualdad de porcentajes entre los dos centros del ejemplo **no prueba MCAR**: todavía podría existir una relación con las respuestas que no vemos.

### MAR: la ausencia puede depender de lo que sí observamos

En **Missing At Random**, una vez condicionamos por la información observada pertinente, la ausencia no depende adicionalmente del valor que falta. Por ejemplo, supongamos que un centro utiliza un formulario opcional y otro lo envía a todos; dentro de cada centro, imaginemos que responder no depende de la satisfacción. La tasa puede variar entre centros y, aun así, el mecanismo ser MAR *dado el centro*.

La expresión «at random» puede confundir: no significa que falten respuestas al azar en toda la población. Tampoco basta con tener una columna `centro` para demostrar el supuesto. Debemos preguntarnos si hemos observado y usado información suficiente para que esa condición sea razonable.

### MNAR: la ausencia todavía depende de lo que falta

En **Missing Not At Random**, incluso después de tener en cuenta los datos observados relevantes, la probabilidad de ausencia sigue dependiendo de valores no observados. Por ejemplo, dentro de un mismo centro, las personas más insatisfechas podrían evitar responder precisamente por su experiencia.

La [revisión metodológica sobre datos ausentes](https://pmc.ncbi.nlm.nih.gov/articles/PMC5860376/) explica que los datos disponibles pueden aportar evidencia contra MCAR, pero no permiten distinguir de forma concluyente entre MAR y MNAR por sí solos. El conocimiento del proceso, datos adicionales y análisis de sensibilidad ayudan a valorar las hipótesis.

## Investigar antes de elegir una estrategia

Una revisión inicial puede seguir este recorrido:

```text
¿Cuánto falta? → ¿En qué grupos y periodos? → ¿Cómo se capturó?
     ↓                    ↓                         ↓
conteos y tasas     comparar poblaciones      hipótesis documentadas
                                                    ↓
                            alternativas + evaluación + sensibilidad
```

Por ejemplo, una tasa de ausencia mayor en un centro puede señalar un formulario distinto o una migración incompleta. Si la columna falta solo después de una fecha, quizá haya cambiado la instrumentación. Conviene conservar tanto los **conteos** como los porcentajes: un 50 % sobre dos registros no ofrece la misma evidencia que sobre miles.

Hablar con quienes conocen el proceso y revisar los cambios de sistema puede revelar explicaciones que no aparecen en los datos. Comparar tasas por variables observadas ayuda a generar hipótesis; no demuestra que no exista dependencia de algo que no hemos medido.

## Imputación, indicadores y leakage

En un pipeline predictivo, las estadísticas de imputación se ajustan solo con **train** y se aplican sin volver a ajustarlas en validación, test y producción. De lo contrario, la evaluación incorpora información de datos reservados. En cross-validation hay que repetir el ajuste dentro de cada fold de entrenamiento. El siguiente artículo muestra esta disciplina con [pipelines y data leakage](/posts/preprocesamiento-pipelines-data-leakage).

Un indicador como `satisfaccion_ausente` puede informar al modelo de que hubo un hueco. No recupera la respuesta real y puede fallar si cambia el proceso de captura: por ejemplo, cuando un nuevo formulario deja de registrar automáticamente un campo. Conviene evaluar por periodos y grupos, y monitorizar las tasas en producción.

Para inferencia estadística, la **multiple imputation** puede representar parte de la incertidumbre generando varias versiones plausibles y combinando resultados con un método apropiado. Requiere supuestos y un modelo compatibles con el análisis; no transforma automáticamente un mecanismo MNAR en MAR ni elimina la necesidad de examinar sensibilidad.

Una etiqueta ausente plantea otra cuestión: no es lo mismo completar una entrada que inventar el resultado que queremos predecir. Antes de excluir ejemplos sin etiqueta o de asignarles un valor, hay que estudiar cómo se obtienen las etiquetas y qué población quedará representada.

## Reproduce el experimento

El código original y sus pruebas están en [missing-data-sensitivity](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/missing-data-sensitivity). La máscara conserva el centro y oculta los valores seleccionados:

```python
def mask(rows):
    return [
        {'group': row['group'],
         'value': None if row['missing'] else row['value']}
        for row in rows
    ]
```

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/missing-data-sensitivity
python3 missing.py
python3 -m unittest -v
```

Las pruebas comprueban que ambos escenarios tienen exactamente las mismas observaciones, que faltan tres valores por centro y que las medias completas son 32,5 y 62,5. El ejemplo utiliza datos sintéticos, no entrena un modelo y no demuestra que un mecanismo de ausencia concreto haya generado las respuestas.

Como ejercicio, prueba un valor oculto de 45. La media completa coincide entonces con la observada. ¿Significa eso que cada respuesta ausente era 45? No: distintas combinaciones de valores podrían producir la misma media. Piensa qué información adicional necesitarías antes de tomar una decisión sobre clientes reales.

## Referencias

- [Principled Approaches to Missing Data in Epidemiologic Studies](https://pmc.ncbi.nlm.nih.gov/articles/PMC5860376/): mecanismos y límites de lo que se puede comprobar con los datos observados.
- [Missing data: A statistical framework for practice](https://pmc.ncbi.nlm.nih.gov/articles/PMC7615108/): supuestos y relación entre ausencia y variables observadas.
- [scikit-learn: imputación de valores ausentes](https://scikit-learn.org/stable/modules/impute.html).
- [scikit-learn: cómo evitar data leakage](https://scikit-learn.org/stable/common_pitfalls.html#data-leakage).
