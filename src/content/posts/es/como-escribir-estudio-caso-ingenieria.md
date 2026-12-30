---
id: "P174-CASE-STUDY"
title: "Cómo escribir un estudio de caso de ingeniería con evidencia verificable"
published: "2026-12-12T13:00:00Z"
locale: "es"
translationKey: "writing-engineering-case-study-evidence"
slug: "como-escribir-estudio-caso-ingenieria"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P047", "P058", "P095", "P168-PRODUCT-PROBLEM"]
description: "Presenta el problema, las decisiones y los resultados de un proyecto sin exagerar lo que demuestran las métricas."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["portfolio", "ingenieria-de-software", "comunicacion", "benchmarks"]
---

«La nueva arquitectura mejoró el rendimiento un 40 %». La frase suena convincente, pero no nos dice qué se midió, con qué carga ni si el cambio benefició a quienes usan el producto. Tampoco sabemos si hubo otros cambios al mismo tiempo.

Un buen estudio de caso permite seguir el camino desde un problema hasta una decisión y comprobar qué evidencia la respalda. No necesita convertir cada experimento en una historia de éxito. De hecho, explicar una prueba que no permite tomar una decisión puede mostrar mejor el razonamiento que una cifra espectacular sin contexto.

## Empieza por el problema y las restricciones

El lector necesita saber quién tenía una necesidad, qué impedía resolverla y por qué importaba. Describe el contexto de negocio con los datos que puedas compartir y diferencia una observación de una hipótesis. Si el proyecto es personal o didáctico, dilo: no hace falta inventar clientes para que el trabajo sea interesante.

Después presenta las restricciones que influyeron en las opciones: tiempo, presupuesto, compatibilidad, disponibilidad de datos, capacidades del equipo o requisitos de seguridad. Esas condiciones explican por qué una solución razonable en un proyecto puede no serlo en otro.

Una estructura sencilla ayuda a mantener el hilo:

```text
contexto → problema → restricciones → alternativas → experimento → resultado → límites
                                                          │
                                                   siguiente decisión
```

El [artículo sobre requisitos verificables](/posts/problema-negocio-requisitos-tecnicos-verificables) muestra cómo formular el problema antes de elegir una solución. Un estudio de caso recupera ese razonamiento y lo contrasta con lo que ocurrió después.

## Enseña la arquitectura que ayuda a entender la decisión

Un diagrama no necesita mostrar cada clase o servicio. Incluye las piezas que participan en la pregunta y sus límites: dónde entra una solicitud, qué componente hace el trabajo, dónde se guardan los datos y qué dependencia externa puede fallar.

Al describir alternativas, evita una comparación en la que la opción elegida sea la única con ventajas. Explica qué se gana y qué se acepta. Si se descartó una opción por falta de tiempo o experiencia, esa razón también forma parte de la decisión. En la [entrega sobre trade-offs](/posts/trade-offs-deuda-tecnica-evolucion-arquitectura) vimos cómo registrar esos costes e incertidumbres.

## Qué hace que una medición sea interpretable

Una cifra necesita al menos una definición de la métrica, unidad, periodo, carga, entorno y método de recogida. En una prueba de rendimiento también importan el calentamiento, el tamaño de muestra, las operaciones incluidas, las excluidas y los errores. Un percentil de duración de una función no equivale a la latencia de una petición completa.

Si comparas versiones, procura que ambas se ejecuten con datos y condiciones equivalentes. Explica los cambios simultáneos y repite la prueba cuando sea posible. Un resultado aislado puede orientar una investigación, pero no demuestra que una diferencia vaya a mantenerse con otra carga o en otra máquina. La [guía de AWS para evaluar rendimiento](https://docs.aws.amazon.com/wellarchitected/latest/framework/perf05-bp02.html) recomienda contrastar las métricas con la carga y los objetivos de la aplicación.

## Caso práctico: medir batches en una GPU

Para ilustrar la estructura usaremos el [laboratorio de inferencia en GPU](/posts/inferencia-gpu-batching-memoria-profiling), un experimento local ya realizado. Su pregunta es: ¿cómo cambian el tiempo de un kernel y una estimación de elementos por segundo cuando agrupamos más entradas?

**Contexto:** una aplicación de inferencia podría necesitar equilibrar tiempo de respuesta y capacidad. El experimento no es esa aplicación: ejecuta una capa densa sintética `1024 → 1024` con ReLU y valores constantes. No hay clientes, ingresos ni mejora de producto medidos.

**Entorno y método:** GPU NVIDIA GeForce RTX 5070 Laptop, CUDA 12.0, 50 ejecuciones de calentamiento y 500 mediciones por batch. El programa comprueba todas las salidas. Los datos y pesos ya estaban en la GPU; se excluyeron transferencias, reserva de memoria, cola, red e inicialización. El kernel es didáctico y no usa una multiplicación de matrices optimizada.

```text
entradas ya en GPU → kernel sintético → salida verificada
                         └→ eventos CUDA miden este intervalo
```

Los eventos CUDA permiten medir operaciones en un stream; NVIDIA explica su uso y sincronización en su [guía de programación](https://docs.nvidia.com/cuda/cuda-programming-guide/02-basics/asynchronous-execution.html). El tiempo medido aquí no es el de una solicitud de usuario.

| Batch | p50 del kernel | p95 del kernel | Elementos/s estimados con batch/p50 |
| ---: | ---: | ---: | ---: |
| 1 | 0,119 ms | 0,122 ms | 8.380 |
| 8 | 0,124 ms | 0,126 ms | 64.750 |
| 32 | 0,442 ms | 0,474 ms | 72.380 |
| 128 | 1,757 ms | 2,270 ms | 72.865 |

**Interpretación:** en esta ejecución, agrupar más elementos aumenta la estimación derivada de la mediana, mientras el tiempo por batch también crece. Entre 32 y 128 elementos la estimación cambia poco y el tiempo del batch aumenta. No hemos demostrado la causa de ese comportamiento ni medido throughput sostenido o latencia de extremo a extremo.

**Decisión:** no elegimos un batch para producción con esta prueba. El siguiente paso sería repetir la medición con un modelo real, entradas representativas, copias, tiempo de espera y objetivos de latencia definidos. Esa decisión es menos vistosa que afirmar una mejora general, pero es la que permite la evidencia disponible.

El [estudio de caso completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/engineering-case-study/CASE_STUDY.md) enlaza el código, el resultado registrado y las instrucciones de reproducción. La combinación de compilador y CUDA usada requirió una opción que omite una comprobación de compatibilidad; el documento la señala y recomienda una combinación oficialmente compatible para una reproducción nueva.

### Una mediana menor puede acompañar a más fallos

Otro [laboratorio local de servicios fiables](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/reliable-services) conserva las muestras individuales de una prueba de carga sintética. El servicio impone una espera de 20 ms y un máximo de cuatro trabajos activos; cliente y servidor se ejecutaron en el mismo proceso. Cada etapa envió 120 solicitudes con un cliente de bucle cerrado.

| Concurrencia del cliente | Respuestas `200` | Respuestas `503` | p50 de todas | p50 solo de `200` |
| ---: | ---: | ---: | ---: | ---: |
| 4 | 120 | 0 | 23,17 ms | 23,17 ms |
| 12 | 12 | 108 | 3,58 ms | 25,58 ms |

Sería engañoso escribir que «la latencia mejoró al subir la concurrencia» basándose solo en la mediana de todas las respuestas. Con concurrencia 12, el 90 % de las solicitudes recibió un `503`, normalmente más rápido que una respuesta procesada. La mediana de las 12 respuestas exitosas fue `25,58 ms`; su p95 fue `27,26 ms`. Son muy pocas observaciones para caracterizar una cola o un servicio real. [Google SRE](https://sre.google/sre-book/monitoring-distributed-systems/) recomienda distinguir la latencia de respuestas fallidas y exitosas precisamente porque los errores rápidos pueden distorsionar el agregado.

```bash
node packages/engineering-case-study/load-evidence.mjs
node --test packages/engineering-case-study/load-evidence.test.mjs
```

El análisis vuelve a calcular percentiles *nearest rank* a partir del JSON archivado; no vuelve a ejecutar la carga. Compara dos niveles de concurrencia de una ejecución sintética, no dos versiones ni una mejora de producto. Una conclusión útil para el caso sería que la saturación y los rechazos deben acompañar a la latencia, y que hace falta una prueba representativa antes de dimensionar un servicio.

El [estudio de caso de PaySafe](/posts/paysafe-caso-estudio-fiabilidad-pagos) aplica esta estructura a una plataforma de entrenamiento ficticia. Incluye un recorrido de pruebas integrado y una observación local de carga, con sus límites; no demuestra que exista un procesador de pagos listo para producción. La demo es ejecutable mediante pruebas, y todavía faltan garantías y validaciones para considerar completo el caso.

## Explica qué hiciste y qué no puedes atribuirte

Si varias personas o equipos participaron, distingue tu contribución de la del conjunto. «Coordiné el diseño de las pruebas» y «el equipo redujo el tiempo de despliegue» comunican responsabilidades diferentes. No atribuyas a una sola persona resultados que dependieron de otras.

También separa resultados observados de beneficios hipotéticos. Una reducción de latencia medida en laboratorio no es automáticamente una mejora de conversión o ingresos. Para sostener esa afirmación haría falta una medición apropiada y tener en cuenta otros cambios y posibles factores de confusión.

Los fallos y decisiones revisadas son parte del trabajo. Explica qué se intentó, qué evidencia contradijo la expectativa y qué se hizo después, sin convertir el relato en una búsqueda de culpables. Las prácticas de [postmortem de Google SRE](https://sre.google/workbook/postmortem-culture/) ofrecen un ejemplo de aprendizaje documentado a partir de fallos.

## Comparte evidencia sin exponer información sensible

Antes de publicar, revisa permisos y obligaciones de confidencialidad. Un repositorio, una captura o un log puede contener credenciales, datos personales, nombres de clientes o detalles internos. Cuando no puedas compartir datos reales, usa un conjunto sintético y explica qué propiedades conserva y cuáles no.

Enlaza una demo, código, configuración o resultados cuando estén disponibles. Si una pieza no puede publicarse, indícalo y describe hasta dónde puede verificarse la afirmación. No presentes una captura como si demostrara una prueba de carga que nadie puede reproducir.

## Una revisión final antes de publicar

Pide a alguien que no participó en el proyecto que responda: ¿qué problema intentabas resolver?, ¿qué cambiaste?, ¿qué demuestra la medición? y ¿qué sigue sin saberse? Si necesita preguntarlo, quizá falte contexto en el texto.

Un estudio de caso útil deja al lector con una decisión y su justificación, no solo con una lista de tecnologías. El [caso reproducible](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/engineering-case-study/CASE_STUDY.md) muestra una forma de hacerlo con un experimento pequeño y sus límites a la vista.
