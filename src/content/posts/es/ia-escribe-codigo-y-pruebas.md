---
id: VDE-09
title: "La IA escribe el código y también las pruebas. ¿Quién verifica el resultado?"
published: 2026-12-23T12:09:00Z
locale: es
translationKey: vde-09
slug: ia-escribe-codigo-y-pruebas
draft: true
status: draft
description: "Un descuento de medio céntimo sirve para construir un evaluador independiente y diseñar una comparación entre tres formas de trabajar con agentes."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, inteligencia-artificial, agentes, testing]
---

Le pides a un agente de IA que aplique un descuento del 50 % a un producto de tres céntimos. Te devuelve una función, varias pruebas y una explicación de por qué el cliente debe pagar dos céntimos.

La tienda espera cobrar uno. ¿Quién se ha equivocado?

Antes de abrir el código necesitamos averiguar qué cantidad se redondea. Si calculas el precio final, obtienes un céntimo y medio y puedes redondearlo a dos. Si redondeas primero el descuento, restas dos a los tres iniciales y queda uno. Los dos cálculos admiten una explicación razonable y una batería de pruebas coherente.

Este ejemplo es ficticio. Vamos a utilizarlo para diseñar una evaluación de código generado por agentes. He ejecutado el evaluador con implementaciones escritas para el laboratorio. **La comparación entre agentes y formas de trabajo sigue pendiente.** Esa diferencia importa especialmente en una serie que intenta averiguar si el propio método de evaluación resulta útil.

## Cuando una explicación convincente llega demasiado pronto

Imagina que el requisito original sólo decía «aplicar el porcentaje y redondear al céntimo más cercano». Un desarrollador podría haber elegido el mismo cálculo que el agente. Pedirle que escriba más pruebas con esa interpretación puede reforzarla. Incluso otro revisor podría llegar a la misma conclusión al leer primero el parche.

Para saber qué se espera de la tienda, empezaría con dos recibos de ejemplo acordados con quien define la promoción. Uno que permita entender el caso habitual y otro en el que las dos interpretaciones produzcan resultados diferentes. Los congelaría antes de evaluar una implementación.

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · Separar el parche de su evaluación" tabindex="0">

| Precio inicial | Promoción | Descuento redondeado | Cliente paga |
|---|---|---|---|
| 100,00 € | 10 % | 10,00 € | 90,00 € |
| 0,03 € | 50 % | 0,02 € | 0,01 € |

</div>

En el primer recibo los dos algoritmos coinciden. En el segundo separamos una decisión comercial de una preferencia del programador. Hemos elegido redondear el descuento y resolver los empates hacia arriba. Hay tiendas con otras reglas. Tampoco hemos definido aquí cómo distribuir un descuento global entre varias líneas de una factura.

<iframe src="/assets/interactive/vde/index.html?lab=9" title="¿Dónde se redondea el descuento?" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

## Cómo construir una comprobación independiente

Vamos a representar el precio en céntimos enteros y el porcentaje en puntos básicos. Un punto básico es una diezmilésima, así que el 50 % equivale a 5.000 puntos. La entrada de la función es una pareja `(cents, bps)` de enteros entre cero y diez mil. El resultado debe ser otro entero.

Para valores no negativos, sumar media unidad del divisor antes de hacer la división entera permite redondear los empates hacia arriba. Con tres céntimos y 5.000 puntos obtenemos `(15000 + 5000) // 10000 = 2` céntimos de descuento. Restamos esos dos céntimos al precio.

En `evaluate.py` he escrito ambas interpretaciones como controles.

```python
def correct(amount, rate):
    return amount - (amount * rate + 5000) // 10000


def wrong(amount, rate):
    return (amount * (10000 - rate) + 5000) // 10000
```

El evaluador utiliza diez respuestas tabuladas aparte. Si calculáramos la respuesta esperada llamando en cada caso a `correct`, un cambio accidental en esa función podría modificar al mismo tiempo el criterio y uno de los candidatos que utilizamos para comprobarlo.

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-09/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

Puedes reproducir la comparación local con Python 3, sin acceso a un modelo.

```bash
python3 -B evaluate.py demo
python3 -B evaluate.py
```

La primera implementación coincide con las diez respuestas. La segunda falla en las posiciones 2, 3 y 8, que corresponden a un céntimo al 50 %, tres al 50 % y cinco al 10 %. Las tres discrepancias tienen la misma causa. La segunda orden ejecuta tres pruebas del evaluador, entre ellas un control adicional que trunca el descuento.

La forma de la respuesta también importa. Una lista incompleta no debería poder obtener una puntuación perfecta por acertar el único ejemplo que contiene. Y en Python `False == 0` es verdadero. Como hemos pedido importes enteros, comprobamos el tipo antes de comparar.

## Qué separaría del espacio de trabajo del agente

En una tarea real me parece razonable que el agente escriba pruebas, corrija el código y vuelva a intentarlo. Ese ciclo le permite detectar sus propios errores. Para estudiar el resultado quiero conservar además una referencia que no vaya cambiando con cada intento.

<a href="/assets/visuals/vde/ia-escribe-codigo-y-pruebas.svg"><img src="/assets/visuals/vde/ia-escribe-codigo-y-pruebas.svg" width="880" height="510" loading="lazy" alt="El autor del cambio recibe la tarea y produce un parche. El evaluador conserva una tabla aparte. La ejecución del candidato devuelve resultados y el evaluador los compara con la referencia." style="max-width:100%;height:auto" /></a>

Esta separación tiene una consecuencia práctica. Si el agente descubre que un ejemplo de referencia es contradictorio, debería poder señalarlo. Una persona revisa entonces la regla y decide si hace falta corregirla. En ese caso repetiría la comparación de todas las soluciones afectadas con el criterio actualizado. Cambiar sólo la expectativa que falla en una ejecución concreta haría difícil comparar los resultados.

La [guía de Anthropic sobre evaluaciones de agentes](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) distingue entre observar cómo se desarrolla un intento y comprobar qué estado deja en el entorno. En el ejemplo del descuento, la explicación puede ser útil para revisar el razonamiento. El recibo determina si el cliente ha pagado el importe acordado.

## Cómo ensayar el proceso con un candidato

En `agent-brief.md` encontrarás la tarea que recibiría el participante. La solución debe ofrecer una función `total(cents, bps)` en `candidate.py`. Para ensayar el mecanismo sin IA puedes copiar una de las dos funciones anteriores con ese nombre, conservando el orden de los argumentos.

Primero prepara las entradas en el directorio del evaluador.

```bash
python3 -B evaluate.py inputs > inputs.json
```

En otro directorio coloca únicamente `runner.py`, `inputs.json` y el candidato ya revisado. El ejecutor llama a la función una vez por pareja y escribe una lista en el mismo orden.

```bash
python3 -B runner.py < inputs.json > outputs.json
```

Devuelve sólo `outputs.json` al directorio del evaluador y ejecuta la comparación.

```bash
python3 -B evaluate.py outputs.json
```

El programa indica las posiciones fallidas y devuelve un código de error cuando las hay. El ejecutor importa el código del candidato. Separar directorios facilita el ejercicio, pero un directorio diferente en tu equipo no aísla un programa desconocido. Para evaluar parches ajenos hace falta revisar el código y utilizar un entorno desechable con recursos limitados, sin secretos ni acceso de escritura al evaluador.

Conserva las salidas completas y los fallos de ejecución. Si un candidato nunca termina, no habrá una lista válida para `grade`. Ese intento también debe quedar registrado. Excluirlo porque nunca produjo una puntuación puede favorecer precisamente a las variantes más inestables.

## El experimento que todavía falta hacer

Me gustaría comparar tres instrucciones sobre la misma tarea, con el mismo requisito de redondeo en todas. Las variantes están escritas en el fichero de trabajo.

<div class="overflow-x-auto" role="region" aria-label="Tabla 2 · Separar el parche de su evaluación" tabindex="0">

| Grupo | Instrucción adicional |
|---|---|
| A | Resolver la tarea con el procedimiento habitual y explicar la decisión |
| B | Aplicar TDD y conservar la secuencia de prueba fallida, implementación y refactorización |
| C | Declarar la propiedad, demostrar que una prueba detecta un defecto plausible y delimitar la evidencia |

</div>

El grupo A podría decidir escribir pruebas por iniciativa propia. El B también podría encontrar excelentes contraejemplos. No intentaría impedírselo. Anotaría tanto la instrucción asignada como el procedimiento observado para poder explicar qué se está comparando.

Antes de ejecutar el ensayo fijaría la versión del modelo, el presupuesto, las herramientas, la revisión inicial del repositorio y el máximo de reintentos. Cada intento empezaría con una conversación nueva. Alternaría el orden de los grupos y utilizaría más de una familia de problemas. Por ejemplo, añadiría una tarea de sincronización de estados y otra de recuperación tras una interrupción.

Los diez casos publicados aquí sirven para practicar. Para medir generalización necesitaríamos otros casos reservados y tareas que no revelasen la respuesta en la documentación accesible al agente. Si el participante puede leer este artículo, acertar los diez recibos tiene un significado muy distinto.

## Qué resultado me interesaría publicar

Mediría cuántos cambios incorrectos acepta cada procedimiento, cuántos correctos bloquea, qué defectos distintos sobreviven y cuánto trabajo necesita una persona para revisar el resultado. Registraría también tiempo de ejecución, tokens, coste del proveedor y abandonos. Una solución que necesita cinco intentos y una que acierta al primero pueden terminar con el mismo resultado funcional.

No contaría como éxitos independientes los tres recibos que fallan por redondear el precio final. Tampoco atribuiría a VDE una ventaja si el grupo C recibe ejemplos de negocio mejores que los otros dos. Para estudiar ese efecto haría falta otro experimento.

Para poner a prueba el evaluador, escribe una tercera función que cobre siempre el precio íntegro salvo en los diez casos publicados. Pasará la tabla. Ahora busca un recibo que la contradiga y guárdalo fuera del alcance del candidato. Esa función tramposa explica por qué un resultado perfecto sobre una lista conocida sigue dejando abierta la pregunta que interesa en una revisión. ¿Qué hará este programa con el próximo pedido?

---

**VDE en pruebas · 09 de 10**

Anterior · [¿Cuándo debemos volver a ejecutar una prueba después de un cambio?](/posts/integracion-continua-vigencia-pruebas)

Siguiente · [Cómo probar Verification-Driven Engineering en un equipo y decidir si merece la pena](/posts/evaluar-verification-driven-engineering)
