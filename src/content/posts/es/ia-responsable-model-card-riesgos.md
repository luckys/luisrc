---
id: "P166-RESPONSIBLE"
title: "IA responsable: documentar riesgos y límites con una model card"
published: "2026-12-04T13:00:00Z"
locale: "es"
translationKey: "responsible-ai-model-card-risk"
slug: "ia-responsable-model-card-riesgos"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P093", "P124", "P134"]
description: "Construye una model card a partir de un experimento real y aprende a registrar errores, usos previstos y riesgos."
author: "Luis Ramírez Calle"
series: "MLOps e inferencia"
tags: ["ia-responsable", "mlops", "riesgos", "model-cards"]
---

Un equipo recibe un modelo con un 93 % de accuracy y quiere utilizarlo en una aplicación. Antes de aprobarlo necesita saber algo más: ¿sobre qué datos se midió, qué errores cometió y para qué decisiones sería inadecuado?

Una **model card** reúne esa información para que otras personas puedan valorar el uso de un modelo. Vamos a construir una a partir del clasificador Iris que registramos en [MLflow](/posts/mlflow-experimentos-registro-modelos). Es un modelo didáctico pequeño, pero sirve para practicar cómo documentar evidencia y reconocer lo que todavía no sabemos.

## El riesgo depende del uso

El mismo error tiene consecuencias diferentes según el contexto. Una sugerencia equivocada en un ejercicio puede ser fácil de corregir; un error en una decisión sobre una persona puede causar un daño difícil de reparar. Por eso, antes de elegir una métrica, conviene identificar quién usa el sistema, quién puede verse afectado, qué decisión se toma y qué alternativas existen.

```text
uso previsto → personas y contexto → posibles daños → evaluación → decisión y seguimiento
                      ↑                                            │
                      └──────── nueva evidencia o cambios ──────────┘
```

La responsabilidad no termina al completar un documento. Una ficha útil registra quién puede aprobar el uso, qué falta por evaluar y cómo se revisará cuando cambien el modelo o las condiciones.

## Qué debe contar una model card

No hay una plantilla universal que resuelva todos los casos, pero estas preguntas ayudan a que el lector pueda tomar una decisión informada:

- **Identidad:** versión, artefacto, procedencia, fecha y estado de aprobación.
- **Uso:** para qué se diseñó, a quién se dirige y qué usos no están respaldados.
- **Datos:** origen, población, representación, particiones y limitaciones conocidas.
- **Evaluación:** métricas, tamaños de muestra, errores por segmentos relevantes y condiciones de prueba.
- **Riesgos y controles:** seguridad, privacidad, supervisión, respuesta ante fallos y responsables.
- **Pendientes:** qué no se ha medido, qué se desconoce y cuándo debe revisarse la ficha.

Un campo «no evaluado» puede ser más útil que una afirmación optimista sin pruebas. También debe estar claro si un resultado proviene de una prueba independiente, de datos de desarrollo o de un test que ya se ha utilizado repetidamente.

## Accuracy global, sesgo y grupos

La accuracy cuenta la proporción total de aciertos, pero puede esconder diferencias entre grupos. Si un modelo funciona bien para la mayoría y falla más para un grupo pequeño, el promedio puede dar una imagen incompleta.

El **bias** puede aparecer en la selección y representación de datos, las etiquetas, la elección de una variable objetivo o la forma de usar una predicción. Medir por grupos ayuda a investigar disparidades, pero no explica por sí solo su causa ni define qué es justo en todos los contextos. Hay que elegir segmentos relevantes junto con personas que conozcan el dominio, proteger la privacidad y reconocer cuando no se dispone de datos suficientes.

La **robustez por subgrupos** también puede referirse a diferencias que no son atributos de personas: dispositivos, regiones, idiomas o condiciones de captura. Una muestra pequeña produce estimaciones inestables. Publica el número de casos junto a cada porcentaje y evita afirmar que dos grupos tienen el mismo rendimiento solo porque sus porcentajes observados coinciden.

## Laboratorio: una ficha para el clasificador Iris

El experimento registró un pipeline de estandarización y regresión logística para clasificar tres especies a partir de cuatro medidas de sépalo y pétalo. Seleccionamos la versión 3 comparando tres valores de `C` en validación. El dataset tiene 150 filas: 90 de entrenamiento, 30 de validación y 30 de test estratificado.

La [model card completa](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/model-card/MODEL_CARD.md) identifica el run y el hash del artefacto, describe el uso educativo y prohíbe inferir aptitud para identificación botánica real. El test ya se utilizó en laboratorios anteriores, por lo que no es una evaluación independiente nueva.

| Especie real | Aciertos | Error observado |
| --- | ---: | --- |
| setosa | 10/10 | Ninguno en esta muestra |
| versicolor | 9/10 | Una se clasificó como virginica |
| virginica | 9/10 | Una se clasificó como versicolor |
| **Total** | **28/30** | **Dos errores** |

Cada clase tiene solo diez ejemplos. Estos resultados muestran qué ocurrió en esta partición, no una tasa de error fiable para flores de campo. Las especies son clases de salida, no grupos de personas: esta tabla no demuestra equidad social. Tampoco disponemos aquí de segmentos ambientales o de procedencia para evaluar diferencias de rendimiento entre condiciones de recogida.

Para obtener los recuentos, el código reconstruye la misma partición y compara predicciones con etiquetas. La matriz utiliza filas para la clase real y columnas para la predicha:

```python
matrix = confusion_matrix(y_test, predictions, labels=[0, 1, 2])
for index, name in enumerate(class_names):
    correct = int(matrix[index, index])
    total = int(matrix[index].sum())
    print(name, correct, total)
```

La ejecución completa verifica los hashes esperados de datos y modelo antes de cargar el artefacto local. El formato es **pickle**: solo debe cargarse desde una fuente de confianza, ya que deserializarlo puede ejecutar código. Un hash coincide con los bytes esperados, pero no convierte en seguro un artefacto de origen desconocido.

En el [experimento de drift](/posts/monitorizacion-ml-drift-etiquetas-tardias), sumar artificialmente 1,5 cm a una característica de ese mismo test produjo 23 aciertos de 30. Es una prueba de sensibilidad sintética, no una predicción del rendimiento sobre otra población real. La ficha también señala que el modelo siempre elige una de las tres clases y no detecta automáticamente una especie desconocida.

### De una afirmación a su evidencia

Una ficha es más fácil de revisar cuando cada cifra apunta a su fuente y explica qué se evaluó. En este ejemplo, la [model card](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/model-card/MODEL_CARD.md) enlaza tres archivos: el resumen del run de MLflow, la matriz de confusión y el informe de drift. Los tres se refieren al mismo ejercicio educativo; el informe de drift no aporta una población independiente.

El laboratorio incluye una comprobación de algunas relaciones entre ellos:

```bash
python3 packages/model-card/audit_evidence.py
python3 -m unittest discover -s packages/model-card -p test_audit_evidence.py -v
```

La auditoría suma la matriz y comprueba los recuentos por clase, contrasta la accuracy y los identificadores registrados, compara el hash del artefacto local con el valor declarado y revisa la cifra de la perturbación sintética. Las evidencias archivadas pasan estas comprobaciones; las pruebas también introducen discrepancias controladas para confirmar que se detectan.

La comprobación no carga el modelo ni repite la evaluación. Tampoco autentica las fuentes, revisa todas las frases de la ficha o demuestra que la documentación sea suficiente para aprobar otro uso. Si cambian las métricas, el modelo o el propósito, una persona responsable debe revisar tanto las evidencias como la decisión documentada.

## Explicabilidad no equivale a causalidad

Una explicación puede ayudar a investigar qué entradas influyeron en la salida de un modelo bajo un método y unas condiciones concretas. No necesariamente revela por qué ocurre un fenómeno en el mundo ni garantiza que la predicción sea correcta.

En una regresión logística, los coeficientes dependen del preprocesamiento y de cómo se parametriza el modelo multiclase. Dos medidas correlacionadas también dificultan interpretar sus contribuciones por separado. Antes de comunicar una explicación, documenta el método, sus supuestos y los casos donde deja de ser fiable.

## Privacidad y seguridad de los datos

Iris no contiene registros personales de personas, pero esa propiedad no se hereda al cambiar de dataset. En un proyecto con información personal hay que revisar necesidad y procedencia de los datos, permisos, minimización, retención, acceso y riesgos de exposición. Eliminar un nombre no garantiza por sí solo que un registro no pueda identificarse.

La seguridad también incluye datos y artefactos de entrenamiento: controlar quién puede modificarlos, verificar su procedencia, registrar versiones y proteger secretos y dependencias. Una alteración maliciosa o accidental puede propagarse al modelo. El hash ayuda a detectar cambios frente a una referencia de confianza; debe acompañarse de controles de acceso y revisión.

## Supervisión humana con capacidad de actuar

Poner a una persona al final del proceso no elimina automáticamente el riesgo. Quien revisa necesita información suficiente, tiempo, formación y autoridad para cuestionar la salida, corregirla o detener el proceso. También necesita una vía de apelación o escalado cuando corresponda.

Para el clasificador Iris no hemos diseñado una supervisión operativa ni asignado responsables de producción. La decisión documentada es mantenerlo como ejemplo educativo. Si alguien propone otro uso, habría que estudiar de nuevo el contexto y obtener evidencia adecuada antes de aprobarlo.

## Relacionar la ficha con NIST AI RMF

El **NIST AI Risk Management Framework 1.0** organiza la gestión de riesgos alrededor de cuatro funciones relacionadas:

- **Govern:** asignar responsabilidades y establecer procesos de gestión del riesgo.
- **Map:** comprender el contexto, los usos y las posibles consecuencias.
- **Measure:** evaluar y seguir los riesgos identificados con métodos adecuados.
- **Manage:** priorizar y tratar riesgos, responder a incidentes y revisar decisiones.

No son una lista de casillas que convierta automáticamente un sistema en seguro. Se aplican de forma continua y adaptada al contexto. La [explicación oficial de NIST](https://airc.nist.gov/airmf-resources/airmf/5-sec-core/) desarrolla las funciones y sus relaciones.

## Cuándo volver a abrir la ficha

La ficha debe actualizarse si cambian los datos, el modelo, el uso previsto, las personas afectadas o las condiciones de operación. Una alerta de [drift](/posts/monitorizacion-ml-drift-etiquetas-tardias), un incidente o una evaluación nueva también pueden obligar a revisar la decisión.

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/model-card) incluye la ficha, la matriz de confusión, una prueba y las instrucciones para reproducir los recuentos. Úsalo como punto de partida para hacer preguntas concretas, no como plantilla suficiente para aprobar cualquier modelo. La siguiente entrega explica [cómo interpretar métricas por subgrupo](/posts/ml-metricas-subgrupos-mezcla-datos) y el efecto de la mezcla de datos.
