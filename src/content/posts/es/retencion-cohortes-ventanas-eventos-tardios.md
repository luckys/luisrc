---
id: "P169-RETENTION"
title: "Retención por cohortes: ventanas de tiempo y eventos que llegan tarde"
published: "2026-12-07T13:30:00Z"
locale: "es"
translationKey: "retention-cohorts-windows-late-events"
slug: "retencion-cohortes-ventanas-eventos-tardios"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P169-PRODUCT-METRICS"]
description: "Calcula una retención de 24 a 48 horas y descubre por qué una cohorte madura aún puede cambiar cuando llegan eventos tardíos."
author: "Luis Ramírez Calle"
series: "Producto, liderazgo y comunicación técnica"
tags: ["producto", "retencion", "cohortes", "metricas"]
---

Un informe dice que una de cada tres personas volvió a abrir un proyecto después del onboarding. Al día siguiente, para el mismo grupo, la cifra pasa a dos de cada tres. Nadie ha cambiado su comportamiento: uno de los eventos se había enviado con retraso.

En la [entrega sobre métricas de producto](/posts/metricas-producto-eventos-funnels-cohortes) definimos activación y retención, pero el laboratorio solo calculaba el funnel. Ahora construiremos un ejemplo de retención con dos relojes: cuándo ocurrió una acción y cuándo estuvo disponible para el informe.

## Primero define qué significa volver

Para este ejemplo, una persona entra en la cohorte cuando inicia por primera vez el onboarding. La consideramos retenida si abre un proyecto **desde 24 horas después de ese inicio, incluidas, hasta 48 horas después, sin incluir ese último instante**. Cada persona cuenta como máximo una vez aunque abra varios proyectos.

```text
primer inicio             ventana de retorno                 fin
     │                         │                              │
     0 h                     24 h                           48 h
     └─────────────────────────[ vuelve aquí ────────────────)
```

La métrica que calcularemos es:

```text
retención = personas con al menos una apertura dentro de su ventana
            ──────────────────────────────────────────────────────
            personas de la cohorte cuya ventana ya ha terminado
```

Es solo una definición posible. También podríamos preguntar si alguien volvió en cualquier momento posterior o usar días naturales en una zona horaria. Esas preguntas producen resultados distintos. La [documentación de Amplitude](https://www.amplitude.com/docs/analytics/charts/retention-analysis/retention-analysis-time) muestra opciones de ventanas móviles y fechas de calendario; sus reglas de redondeo e inicios repetidos no son necesariamente las de este laboratorio.

Abrir un proyecto tampoco demuestra por sí solo satisfacción o valor sostenido. La acción debe elegirse y contrastarse con el contexto del producto.

## Cuatro personas ficticias

Usaremos horas enteras desde el comienzo del ejemplo. Todos los inicios se recibieron en el momento en que ocurrieron:

| Persona | Primer inicio | Apertura de proyecto | Llegada de la apertura | ¿Está dentro de su ventana? |
| --- | ---: | ---: | ---: | --- |
| Ana | 0 h | 30 h | 30 h | Sí: su ventana es `[24, 48)` |
| Beto | 1 h | 49 h | 49 h | No: está justo en el final de `[25, 49)` |
| Carla | 2 h | 27 h | 70 h | Sí: su ventana es `[26, 50)` |
| Dani | 20 h | 50 h | 50 h | Sí: su ventana es `[44, 68)` |

Carla abrió el proyecto dentro de su ventana, pero el evento no llegó al sistema de análisis hasta la hora `70`. La diferencia entre esas dos horas es artificial: sirve para observar el efecto de la llegada tardía, no para describir la frecuencia con que ocurre en un servicio real.

## Una cohorte puede estar madura y seguir incompleta

Seleccionemos primero a quienes iniciaron entre las horas `[0, 3)`: Ana, Beto y Carla. En la hora `60`, las tres ventanas ya han terminado. Sin embargo, solo se ha recibido la apertura de Ana que cumple el criterio:

| Corte del informe | Personas maduras | Retornos observados | Retención observada |
| --- | ---: | ---: | ---: |
| Hora 60 | 3 | 1 | 1/3 ≈ 33,3 % |
| Hora 72 | 3 | 2 | 2/3 ≈ 66,7 % |

En la hora `72` ya está disponible el evento de Carla y recalculamos la misma cohorte. La ventana se cerró antes de ambos informes; el cambio procede de la **llegada tardía**, no de una nueva visita ni de un cambio de denominador.

La madurez temporal garantiza que las personas tuvieron la oportunidad de completar la ventana según el reloj del ejemplo. No garantiza que hayamos recibido todos los eventos. Una implementación real necesita decidir cuánto espera, cómo detecta retrasos o pérdidas y si corrige informes ya publicados. Un evento ausente tampoco demuestra por sí solo que la persona no volviera.

## Qué hacer con ventanas todavía abiertas

Si seleccionamos los inicios de `[0, 24)` y calculamos a la hora `60`, la cohorte observada contiene a las cuatro personas. La ventana de Dani termina en la hora `68`, así que todavía no ha madurado. Aunque ya hay una apertura suya, la excluimos tanto del numerador como del denominador hasta que termine la ventana, para aplicar la misma regla a todas las personas evaluadas.

El resultado provisional sigue siendo `1/3`: una persona retenida entre tres con ventana completa. No sería correcto dividir entre cuatro y contar automáticamente a Dani como no retenido. En la práctica también hay que acordar qué ocurre con eliminaciones de cuenta, identidad entre dispositivos, consentimiento y acceso a los datos.

## Ocurrencia, llegada y cortes reproducibles

El laboratorio conserva `happened` para el momento de la acción y `arrived` para cuándo puede conocerla el informe. Para cada corte selecciona primero los eventos observados y después aplica las ventanas de cada persona:

```python
observed = [e for e in events if e.arrived <= as_of and e.happened <= as_of]
mature = {user: start for user, start in cohort.items() if start + 48 <= as_of}
retained = {
    e.user for e in observed
    if e.kind == "open" and e.user in mature
    and mature[e.user] + 24 <= e.happened < mature[e.user] + 48
}
```

`retained` es un conjunto: varias aperturas válidas de una misma persona no aumentan el numerador. El código completo selecciona el primer inicio observado y restringe su hora al intervalo de cohorte. Si no hay personas maduras, devuelve una tasa sin definir en lugar de dividir entre cero.

En este ejercicio todos los inicios llegan a tiempo. En una aplicación real también podrían llegar tarde: entonces incluso la composición de la cohorte podría cambiar. Reconstruir un informe histórico requiere conservar versiones o una fuente que permita saber qué se conocía en cada corte. La identidad puede cambiar o no estar disponible; un identificador pseudónimo debe tratarse con las protecciones apropiadas.

## Reproducir el ejemplo

El [laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/onboarding-retention) funciona en memoria y no necesita instalar dependencias:

```bash
cd packages/onboarding-retention
python3 retention.py
python3 -m unittest -v test_retention.py
```

Las pruebas comprueban el cambio por llegada tardía, la exclusión de una ventana abierta, los límites de 24 y 48 horas, las aperturas repetidas y el caso sin denominador. No hay transporte, almacenamiento, deduplicación por identificador de evento ni plataforma analítica real. Las horas y las personas son ficticias.

Antes de tomar una decisión con retención real, revisa la definición de la acción, la ventana, la cobertura de eventos y el tamaño de la cohorte. Si comparas versiones de producto, también necesitarás un diseño adecuado para distinguir el efecto del cambio de otras diferencias entre usuarios o periodos.

## Para seguir aprendiendo

- [Amplitude: cómo se calcula el tiempo en retención](https://www.amplitude.com/docs/analytics/charts/retention-analysis/retention-analysis-time), sobre ventanas móviles y fechas naturales.
- [Amplitude: cálculo de retención](https://www.amplitude.com/docs/analytics/charts/retention-analysis/retention-analysis-calculation), sobre distintos criterios de retorno y denominadores.
- [Código y pruebas del ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/onboarding-retention).
- [Eventos, funnels y cohortes](/posts/metricas-producto-eventos-funnels-cohortes), la entrega anterior.
