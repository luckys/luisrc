---
id: "P157-DATA"
title: "De datos brutos a una tabla de entrenamiento sin mirar al futuro"
published: "2026-11-30T08:00:00Z"
locale: "es"
translationKey: "ml-data-pipelines-quality-lineage"
slug: "datos-ml-pipelines-calidad-linaje"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P033", "P087", "P092"]
description: "Construye una tabla sintética con validaciones, ventanas temporales y hashes de procedencia para entender los riesgos de datos en ML."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["mlops", "data-engineering", "calidad-de-datos", "lineage"]
---

Un modelo obtiene resultados excelentes en una prueba histórica. Al revisarlo, el equipo descubre que una de sus características incluía eventos que llegaron después del momento en que se habría tomado la decisión. El código calculaba una suma correctamente, pero respondía a una pregunta distinta de la que el sistema tendría que resolver en producción.

Un pipeline de datos para aprendizaje automático necesita algo más que transformar columnas. Debe dejar claro qué información estaba disponible, cuándo madura una etiqueta y cómo se construyó cada versión de la tabla. Vamos a crear un ejemplo pequeño con eventos ficticios para recorrer esas decisiones.

## Del evento a una fila entrenable

Supongamos que queremos preparar datos para predecir si una operación tendrá un resultado binario dentro de siete días. Para cada operación calcularemos dos características del mismo cliente: el número y la suma de operaciones anteriores en una ventana de 24 horas. El objetivo se incorpora solo cuando está disponible una vez transcurrido el periodo definido.

```text
CSV de eventos → validar esquema y fechas → construir características temporales
                         │                              │
                         └──── errores visibles         ↓
                                              incorporar etiquetas maduras
                                                        ↓
                                      separar por fecha → tabla + linaje
```

El ejemplo define el **momento de decisión** como el instante en que llega la operación actual. Para una característica histórica solo usa eventos cuyo instante de ocurrencia cae dentro de las 24 horas anteriores y que ya habían llegado en ese momento. Otros productos pueden tomar la decisión en otro instante: hay que fijarlo antes de calcular las variables.

## Tiempo de ocurrencia no es tiempo de disponibilidad

Un evento puede ocurrir a las `08:00` y llegar a nuestro sistema a las `15:00`. Si reconstruimos una predicción tomada a las `10:00`, ese evento todavía no estaba disponible, aunque su fecha de ocurrencia sea anterior.

En el laboratorio, las fechas están en UTC:

| Evento | Ocurre | Llega | Importe |
| --- | --- | --- | ---: |
| E2 | 1 ene, 12:00 | 1 ene, 12:00 | 1.500 céntimos |
| E3 | 2 ene, 08:00 | 2 ene, 15:00 | 700 céntimos |
| E4 | 2 ene, 10:00 | 2 ene, 10:00 | 1.200 céntimos |
| E5 | 2 ene, 16:00 | 2 ene, 16:00 | 900 céntimos |

Para E4, la decisión se toma a las `10:00`. E3 todavía no ha llegado, por lo que no entra en su historial; E2 sí entra. Para E5, a las `16:00`, tanto E3 como E4 ya están disponibles y están dentro de la ventana: el recuento es `2` y la suma es `1.900` céntimos.

La decisión de E3 se toma cuando llega a las `15:00`. Aunque E4 ocurrió después de E3, ya estaba disponible a esa hora y entra en su historial. No hay contradicción: la regla responde a «qué se sabía al decidir», no solo a «qué ocurrió antes de la operación actual».

En este ejemplo el intervalo de ocurrencia es abierto por ambos extremos: `(decisión − 24 h, decisión)`. La disponibilidad es inclusiva: `available_at ≤ decisión`. Eso supone que todos los eventos con la misma marca de disponibilidad ya están en la instantánea consultada. En un sistema real puede ser necesaria una secuencia o un orden transaccional para resolver empates con más precisión.

## Etiquetas maduras y separación temporal

El archivo también incluye la etiqueta y el instante en que está disponible. El contrato del ejercicio exige que esa fecha sea al menos siete días posterior al evento y no posterior al corte de extracción, `15 de enero de 2026`. E6 tiene una etiqueta disponible el `20 de enero`, así que se registra como **pendiente** y no se incorpora a la tabla resultante.

La fecha de disponibilidad es una afirmación de la fuente. Una validación de fechas no demuestra que la etiqueta sea correcta ni que todos los casos hayan madurado realmente. En un sistema real necesitamos una definición de negocio, una fuente fiable y una política para correcciones y datos tardíos.

Separamos las filas por momento de decisión: antes del `2 de enero a las 12:00` van a `train`; desde ese instante van a `test`:

| Evento | Historial de 24 h: recuento / céntimos | Partición |
| --- | --- | --- |
| E1 | 0 / 0 | train |
| E2 | 1 / 1.000 | train |
| E4 | 1 / 1.500 | train |
| E3 | 1 / 1.200 | test |
| E5 | 2 / 1.900 | test |

La tabla tiene **cinco filas**, tres marcadas como entrenamiento y dos como test. Es intencionadamente diminuta y, como veremos a continuación, esas marcas no forman un backtest temporal válido: las etiquetas de entrenamiento todavía no estaban disponibles cuando comenzaría la prueba. Las dos filas de test tienen el mismo objetivo, por lo que muchas métricas de clasificación serían imposibles o poco informativas. El mismo cliente aparece en ambas particiones; incluso con fechas de entrenamiento válidas, esa separación estudiaría clientes conocidos, no la generalización a clientes nuevos.

### El segundo reloj: cuándo se conocieron las etiquetas de entrenamiento

Ordenar las decisiones por fecha no basta para reconstruir qué habría podido entrenarse en el pasado. Supongamos que ajustamos el modelo al comenzar test, el `2 de enero a las 12:00 UTC`. Las etiquetas de las filas marcadas como entrenamiento se conocieron después:

| Fila | Decisión | Etiqueta disponible |
| --- | --- | --- |
| E1 | 1 ene, 10:00 | 9 ene, 00:00 |
| E2 | 1 ene, 12:00 | 10 ene, 00:00 |
| E4 | 2 ene, 10:00 | 11 ene, 01:00 |

```text
decisiones train ──→ ajuste supuesto / inicio test ──→ maduran etiquetas train ──→ extracción
      1–2 ene                 2 ene, 12:00                    9–11 ene             15 ene
```

El corte de extracción del 15 de enero permite conocerlas retrospectivamente, pero **no las hace disponibles el día 2**. Entrenar con ellas para predecir E3 y E5 introduciría información futura en el entrenamiento. El pipeline construye una tabla didáctica y asigna particiones por fecha de decisión; no afirma haber reproducido una sesión histórica de entrenamiento válida.

La auditoría siguiente fija el instante de ajuste en el límite de la partición. Exige que las decisiones de entrenamiento sean anteriores, que sus etiquetas estén disponibles como máximo en ese instante y que las decisiones de test no sean anteriores. Con la convención del ejercicio, una etiqueta que llega exactamente a la hora del ajuste se considera disponible; un sistema real necesita ordenar la instantánea, la ingesta y el inicio efectivo del entrenamiento.

```bash
python3 packages/ml-data-pipeline/audit_backtest.py
python3 -m unittest discover -s packages/ml-data-pipeline -p test_audit_backtest.py -v
```

La auditoría identifica E1, E2 y E4 como etiquetas aún no disponibles y deja **cero filas elegibles** para ese ajuste. La solución no es ocultar el fallo: harían falta datos anteriores con etiquetas maduras y un periodo posterior independiente para probar el modelo. Si se ajusta después de que lleguen las etiquetas, los eventos de test también tienen que ocurrir después del nuevo ajuste. Esta comprobación solo cubre los relojes indicados: no verifica revisiones de la fuente, correcciones, selección de hiperparámetros ni ausencia de otras fugas. La [investigación sobre datos revisados y evaluación temporal](https://www.mdpi.com/2078-2489/17/12/1295) explica por qué importa reconstruir la información disponible en cada instante histórico.

Si después ajustamos una media, un imputador o un escalador, esos parámetros deben aprenderse del entrenamiento y aplicarse sin reajustarlos sobre test. La [guía de scikit-learn sobre data leakage](https://scikit-learn.org/stable/common_pitfalls.html) muestra por qué incluso el preprocesado puede filtrar información.

## Validar antes de transformar

El laboratorio rechaza un esquema distinto al esperado, campos vacíos, IDs duplicados, importes no positivos, etiquetas fuera de `0` y `1`, fechas sin zona horaria y registros que incumplen las reglas temporales. No intenta corregirlos silenciosamente. Una política de producción podría poner registros en cuarentena en lugar de detener todo el lote, pero debe informar de cuántos se aceptaron y por qué se rechazaron los demás.

Los esquemas también evolucionan. Añadir una columna opcional, cambiar una unidad o renombrar un campo no tiene el mismo impacto. Antes de aceptar una nueva versión conviene definir compatibilidad, valores por defecto y tratamiento del histórico, además de probar las transformaciones afectadas. Este ejemplo fija una sola versión y rechaza cualquier cambio de columnas.

La prueba principal comprueba la disponibilidad tardía de E3 y los límites de la ventana. Otra cambia todas las etiquetas y verifica que las características no cambian. La etiqueta se utiliza para construir la columna objetivo, no para calcular el historial:

```python
history = [
    event for event in events
    if event["id"] != current["id"]
    and event["customer"] == current["customer"]
    and decision - timedelta(hours=24) < event["event"] < decision
    and event["available"] <= decision
]
```

Es una implementación directa para seis filas. Su coste crece mal al comparar cada fila con todas las demás; no es la estrategia adecuada sin cambios para millones de eventos. Además, no resuelve versiones o correcciones de eventos, consentimientos ni una instantánea transaccional real.

## Linaje: poder explicar de dónde salió la tabla

Junto al CSV, el pipeline escribe un manifiesto con SHA-256 de la entrada, del propio código y de la salida, además de la versión del esquema, el corte, la regla temporal y las filas pendientes. Si el contenido cambia, los hashes ayudan a detectar que ya no estamos ante los mismos bytes.

Un hash no demuestra que los datos sean correctos ni conserva por sí mismo las dependencias, permisos o decisiones humanas. Para una ejecución reproducible también hay que registrar versiones del entorno, parámetros, fuentes y transformaciones, y conservar los artefactos según la política del proyecto. Estándares como [OpenLineage](https://openlineage.io/docs/) proporcionan un modelo para registrar relaciones entre trabajos, ejecuciones y datasets; nuestro JSON es deliberadamente mucho más pequeño.

## ETL, ELT y elección de herramientas

En **ETL**, la transformación suele realizarse antes de cargar los datos en el destino; en **ELT**, se cargan primero y se transforman después en el sistema de destino. Son descripciones de dónde ocurre el trabajo, no garantías automáticas de calidad o de ausencia de filtraciones.

Un lote diario puede ser suficiente cuando los datos y decisiones toleran ese retraso. Un flujo continuo puede reducir parte de la espera, pero añade cuestiones de eventos tardíos, duplicados, estado y recuperación. Un **DAG** representa dependencias entre tareas, por ejemplo validar antes de generar la tabla y publicar solo después de que pasen los controles; un diagrama no sustituye la gestión de fallos o reejecuciones.

Para un volumen pequeño, SQL o un script con Python pueden ser suficientes; **pandas** puede facilitar transformaciones tabulares en memoria. **Spark** puede ser útil cuando el volumen o la distribución de datos justifican su operación. La elección depende del tamaño, el entorno y los requisitos, no de que una herramienta sea intrínsecamente más profesional.

## Reproducir el laboratorio

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-data-pipeline) incluye el CSV sintético, el código, la tabla generada y el manifiesto. Desde su raíz:

```bash
python3 packages/ml-data-pipeline/pipeline.py
python3 packages/ml-data-pipeline/verify.py
python3 -m unittest discover -s packages/ml-data-pipeline -p test_pipeline.py -v
```

No se entrena ningún modelo ni se utilizan datos reales. La tabla conserva `event_id` y `customer_id` para identificar filas y estudiar agrupación; no implica que esos identificadores deban pasarse como características al modelo. Antes de publicar o entrenar con datos reales habría que revisar también privacidad, acceso y la equivalencia entre las variables calculadas en entrenamiento y las disponibles al servir predicciones.

## Para seguir aprendiendo

- [Scikit-learn: errores habituales y data leakage](https://scikit-learn.org/stable/common_pitfalls.html).
- [OpenLineage: documentación](https://openlineage.io/docs/), sobre trabajos, ejecuciones y datasets.
- [Código, datos sintéticos y resultados](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/ml-data-pipeline).
