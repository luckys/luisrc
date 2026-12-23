---
id: VDE-02
title: "Verification-Driven Engineering: un experimento para decidir qué verificar antes de programar"
published: 2026-12-23T12:02:00Z
locale: es
translationKey: vde-02
slug: verification-driven-engineering
draft: true
status: draft
description: "De Rattle y AnTT a una función que reparte trabajo. Una propuesta experimental para discutir qué evidencia hace falta antes de aceptar un cambio."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, diseno-de-software, tdd, verificacion-formal]
---

Tienes dos trabajos pendientes y un proceso que puede atender hasta tres a la vez. Le pides el siguiente lote y te devuelve una lista vacía. Revisas las pruebas. Comprueban que nunca se supera la capacidad del proceso y que nunca se solicitan más trabajos de los disponibles.

La lista vacía cumple las dos condiciones. Si el proceso repite esa decisión cada minuto, puedes tener una cola perfectamente ordenada que nadie atiende.

Al preparar el [ejemplo del inventario](/posts/todas-las-pruebas-pasan-software-incorrecto) me preguntaba qué entrada faltaba en las pruebas. Aquí podemos probar todos los tamaños de cola que queramos y seguir dando por buena la respuesta. Esta vez lo que falta está en la propia descripción de lo que esperamos.

A la idea que estoy explorando le he dado un nombre provisional, **Verification-Driven Engineering**, o ingeniería guiada por verificación. Voy a utilizar **VDE** para referirme a ella durante la serie. Es un experimento personal. Todavía estoy averiguando si resulta útil en un equipo y en qué cambios acaba generando más trabajo del que ahorra.

## La pregunta que me llevó de Rattle a una cola de trabajos

La idea surgió al estudiar [Rattle y AnTT](https://github.com/anthropics/rattle). Me interesaba especialmente qué ocurre cuando una función se apoya en una condición que alguien tiene que garantizar.

Imagina una función que accede a una posición de un array. Podría exigir que el índice sea válido. Esa condición previa, o **precondición**, facilita razonar sobre el cuerpo de la función. A cambio, en cada lugar desde el que se llama hay que establecer que la posición existe. Si la colección puede cambiar entre la comprobación y el acceso, también necesitamos explicar qué lo impide.

La función puede comprometerse a devolver el elemento de esa posición. Eso describe el resultado cuando termina normalmente, una **postcondición**. Quedan preguntas distintas sobre si terminará, si puede fallar y qué otros datos podría modificar. En una aplicación web, garantizar que cualquier respuesta enviada tiene un formato válido deja abierta la posibilidad de que una petición se quede esperando indefinidamente.

En la [guía de Rattle](https://github.com/anthropics/rattle/blob/main/rattle/docs/GUIDE.md#contracts) se ve cómo la especificación y el programa dan lugar a obligaciones que hay que resolver. Rattle trabaja con una representación intermedia del programa. [AnTT](https://github.com/anthropics/rattle/blob/main/antt/README.md) permite expresar proposiciones y comprobar demostraciones mediante un sistema de tipos dependientes.

¿Qué significa aquí «dependiente»? Imagina que, además de tener un número entero, quieres disponer de una justificación de que ese número cabe en una colección de longitud concreta. La proposición que hay que justificar cambia con el índice y la longitud. Una demostración de que dos es menor que cinco serviría para esa pareja. Para una colección de dos elementos ya no serviría.

Hay una distancia considerable entre ese proceso y una prueba en Python. En los laboratorios de esta serie no utilizo Rattle para verificar nuestras aplicaciones. Lo que quiero trasladar a una revisión de código es la costumbre de preguntar **qué queda por justificar, quién puede hacerlo y de qué depende la respuesta**.

El propio [modelo de confianza de Rattle](https://github.com/anthropics/rattle/blob/main/rattle/docs/THREAT_MODEL.md) es una lectura útil para entender por qué importa delimitar qué se ha comprobado. Incluso con herramientas capaces de comprobar demostraciones, una especificación puede describir algo diferente de lo que necesita el usuario.

## Completar el contrato obliga a decidir cómo queremos trabajar

Volvamos al proceso que extrae trabajos de la cola. Llamaremos `s` al número de trabajos disponibles, `q` a la capacidad de un lote y `r` a la cantidad elegida. Los tres son enteros no negativos. Supondremos que cualquier trabajo puede ejecutarse y que el trabajador debe aprovechar toda la capacidad disponible.

La última frase es una decisión de producto. Si tuviéramos que esperar a llenar un camión para que el transporte fuera rentable, devolver cero con dos paquetes y tres plazas podría ser una decisión razonable. Antes de hablar con alguien de operaciones habría dos diseños defendibles.

Acordado el comportamiento, podemos escribir estas condiciones.

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · De la intención a la decisión" tabindex="0">

| Condición | Qué protege | Qué ocurriría si faltase |
|---|---|---|
| `0 ≤ r ≤ s` | El lote cabe en la cola | Podríamos prometer trabajos inexistentes |
| `r ≤ q` | El trabajador tiene capacidad | Podríamos sobrecargarlo |
| `r = s` o `r = q` | Se agota la cola o se llena el lote | Podríamos dejar trabajo y capacidad sin usar |

</div>

¿Por qué la tercera condición resuelve el problema? Si quedan dos trabajos y caben tres, el resultado debe ser dos o tres. La primera condición elimina tres. Cuando hay cinco y caben tres, la segunda elimina cinco. Cuando las cantidades coinciden, las dos alternativas designan el mismo número. Acabamos de deducir una implementación muy pequeña, el mínimo de ambas cantidades.

Hemos separado una descripción útil para hablar con operaciones de la manera de calcular el resultado. Esa separación facilita discutir un cambio. Por ejemplo, reservar una plaza para trabajos urgentes modificaría la capacidad efectiva. Habría que acordar qué hacer cuando la capacidad sea cero antes de restarle uno.

## Laboratorio de 25 entradas y tres implementaciones

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-02/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

En `batch.py` se pueden leer por separado las dos versiones del contrato.

```python
def limits(pending, capacity, result):
    return 0 <= result <= pending and result <= capacity


def full(pending, capacity, result):
    return limits(pending, capacity, result) and result in (pending, capacity)
```

El programa recorre los valores de cero a cuatro para la cola y para el límite. Hay cinco posibilidades para cada uno, así que podemos probar las 25 parejas. Ejecuta el ejemplo con Python 3.

```bash
python3 -B batch.py
```

<div class="overflow-x-auto" role="region" aria-label="Tabla 2 · De la intención a la decisión" tabindex="0">

| Implementación | Incumplimientos de los límites | Incumplimientos del contrato completo |
|---|---|---|
| Elegir el mínimo | 0 | 0 |
| Devolver siempre cero | 0 | 16 |
| Llevarse toda la cola | 10 | 10 |

</div>

Los 16 casos aparecen cuando ambas entradas son positivas. Hay cuatro valores positivos de cada lado. Los diez de la tercera fila corresponden a coger uno de más o varios de más. Con capacidad cero hay cuatro colas demasiado grandes, con capacidad uno hay tres, después dos, una y ninguna.

<iframe src="/assets/interactive/vde/index.html?lab=2" title="Busca un lote que incumpla el contrato" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Prueba ahora con cola cero y capacidad cuatro. El programa que siempre devuelve cero acierta. Un **contraejemplo** necesita una combinación concreta de entrada y resultado que contradiga la propiedad. Decir que una implementación «parece sospechosa» nos orienta, pero todavía nos queda encontrar dónde se equivoca.

## Qué probaría en una solicitud de cambios

Podríamos rellenar una ficha para cada función. En el cálculo del lote, gran parte del texto repetiría lo que ya dice el código. Me resulta más útil partir de la decisión que tengo que tomar. En este caso, ¿puedo sustituir el cálculo del lote en el trabajador?

<a href="/assets/visuals/vde/verification-driven-engineering.svg"><img src="/assets/visuals/vde/verification-driven-engineering.svg" width="880" height="510" loading="lazy" alt="El riesgo motiva una propiedad. Se comprueba que detecta un defecto, se prueba el cambio y se revisa el alcance. Una política distinta obliga a volver al contrato." style="max-width:100%;height:auto" /></a>

Para la función pura dejaría en la revisión una nota breve.

> El trabajador debe llenar el lote siempre que haya trabajo elegible. Con dos trabajos y tres plazas tiene que elegir dos. Una versión que devuelve cero debe fallar. Comprobaremos las 25 parejas pequeñas y revisaremos las ramas para cantidades mayores. Si añadimos prioridades, revisaremos qué significa estar disponible.

La nota permite tomar cuatro decisiones que me gustaría evaluar a lo largo de la serie.

1. **Elegir la obligación.** Identificar una afirmación observable y el punto en que debe cumplirse. Aquí observamos el tamaño al volver de la función.
2. **Probar el criterio.** Introducir un error plausible y ver si la comprobación distingue los dos comportamientos por la razón prevista.
3. **Delimitar la evidencia.** Conservar el resultado junto con la versión de la regla, las entradas y la implementación. Anotar qué cambio nos obligaría a revisarlo.
4. **Decidir cuánto invertir.** Establecer qué duda justifica otra comprobación y cuándo dar por terminado el trabajo. Si falta algo imprescindible, reducir el alcance que vamos a aceptar.

Si tuviera que desplegar el trabajador completo, me quedaría una objeción importante. Dos procesos podrían contar los mismos trabajos y llevarse ambos el primer lote. La función seguiría siendo correcta. Ahora necesito observar la adjudicación de identificadores en la cola compartida. He cambiado la pregunta y, con ella, el diseño del experimento.

## Qué aporta esto si ya hacemos TDD

Si utilizas desarrollo guiado por pruebas (_test-driven development_, TDD), probablemente ya hayas escrito el ejemplo de dos trabajos antes de implementar el mínimo. Mantendría ese ciclo de prueba que falla, corrección y refactorización. Cuando el defecto anterior ya proporciona un buen control, también lo aprovecharía.

Las conversaciones sobre ejemplos de negocio encajan con BDD. El diseño por contrato ayuda a repartir responsabilidades. Las pruebas basadas en propiedades permiten explorar muchas entradas y las de mutación ayudan a revisar el criterio. Podemos usar algunas de estas herramientas sin adoptar todo el conjunto.

La hipótesis que quiero poner a prueba es más concreta. ¿Ayuda a un revisor ver juntos el fallo que se quiere detectar, la comprobación que lo distingue, los supuestos que la invalidan y el coste que estamos dispuestos a aceptar? Si el equipo ya tiene esa información a mano, duplicarla en un documento difícilmente aportará algo.

El nombre también tiene antecedentes. [Kordon y Thierry-Mieg](https://www.lip6.fr/fabrice.kordon/pdf/2010-frommonterey08.pdf) estudiaron la verificación a partir de modelos de ingeniería. En otros ámbitos encontramos [diseño guiado por verificación en hardware](https://csl.yale.edu/~rajit/ps/verification.pdf) y [argumentos de aseguramiento que relacionan afirmaciones y evidencias](https://arxiv.org/abs/2405.15800). Utilizo el término para identificar este ensayo práctico y facilitar que podamos discutirlo.

## Qué me haría abandonar la idea

Si al revisar cambios comparables encontramos los mismos fallos, tardamos más y seguimos sin saber qué riesgo queda pendiente, tendría motivos para retirar parte del proceso. Por eso quiero que los ejemplos incluyan también comprobaciones que resulten inútiles. En este laboratorio, revisar exclusivamente los límites deja pasar al trabajador que nunca trabaja.

Para terminar, modifica el requisito. El trabajador puede empezar sólo cuando reúna al menos dos tareas, salvo que haya recibido una señal de cierre. Busca dos situaciones con la misma cola y capacidad que necesiten respuestas distintas. Si las encuentras, habrás descubierto qué dato falta en la firma de la función antes de escribir la primera línea de la solución.

---

**VDE en pruebas · 02 de 10**

Anterior · [Introducción a Verification-Driven Engineering: ¿qué nos convence de que un cambio funciona?](/posts/todas-las-pruebas-pasan-software-incorrecto)

Siguiente · [Cómo convertir un requisito ambiguo en un contrato verificable](/posts/requisitos-contratos-verificables)
