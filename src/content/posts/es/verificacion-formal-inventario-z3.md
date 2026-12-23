---
id: VDE-07
title: "¿Qué podemos demostrar sobre nuestro inventario con Z3?"
published: 2026-12-23T12:07:00Z
locale: es
translationKey: vde-07
slug: verificacion-formal-inventario-z3
draft: true
status: draft
description: "Del saldo de una tienda a seis consultas con Z3. Buscamos contraejemplos y estudiamos cómo una propiedad cierta puede ocultar un error de aritmética."
author: Luis Ramírez Calle
series: "Verification-Driven Engineering: diseñar software que podamos verificar"
tags: [vde, ingenieria-de-software, z3, verificacion-formal, matematicas]
---

Te enseño una función que descuenta del inventario las unidades reservadas. Luego te enseño una demostración matemática de que, al sumar lo que queda y lo que se ha reservado, recuperamos exactamente la cantidad de partida. ¿Aprobarías el cambio?

Antes de decidir, intenta hacer esta operación con un entero sin signo de ocho bits y aritmética modular. Tenemos cero unidades y alguien reserva una. La resta deja 255. Si sumamos la unidad reservada, volvemos a obtener cero.

La identidad se cumple y acabamos de prometer un producto que no existe.

En el experimento **Verification-Driven Engineering** me interesa saber cuándo merece la pena llevar una pregunta al terreno de los métodos formales. Vamos a resolver una con [Z3](https://github.com/Z3Prover/z3), a construir una demostración que sirve para el modelo y a localizar el punto en que deja de servir para tomar una decisión sobre el programa.

## Qué queremos demostrar sobre una operación

Retomamos la tienda de la [última unidad](/posts/inventario-concurrencia-ultima-unidad). Dejamos a un lado por un momento las dos conexiones a la base de datos. Estudiaremos el efecto de una reserva nueva, aceptada y ejecutada como un paso indivisible.

<div class="overflow-x-auto" role="region" aria-label="Tabla 1 · Una resta con ocho bits" tabindex="0">

| Símbolo | Significado |
|---|---|
| `n` | Cantidad inicial del producto |
| `s` | Unidades disponibles ahora |
| `h` | Unidades comprometidas en reservas |
| `q` | Cantidad que solicita el comprador |
| `s'` y `h'` | Cantidades después de la operación |

</div>

Empezaremos con enteros matemáticos. Para que el estado de partida sea válido, las cantidades disponibles y comprometidas deben ser no negativas y sumar el total inicial. Podemos agrupar esas tres afirmaciones bajo un nombre.

```text
I(s, h, n) = (s ≥ 0) ∧ (h ≥ 0) ∧ (s + h = n)
```

El símbolo `∧` significa que necesitamos todas las condiciones a la vez. Aceptamos una reserva si pide una cantidad positiva y cabe en lo que queda. En la rama de éxito el nuevo estado se obtiene mediante `s' = s − q` y `h' = h + q`.

Con cinco unidades disponibles, dos ya reservadas y un pedido de tres, pasamos de `(5, 2)` a `(2, 5)`. La suma sigue siendo siete. Para generalizar basta con sustituir las dos expresiones en la suma.

```text
s' + h' = (s − q) + (h + q)
        = s + h
        = n
```

Se cancelan las dos apariciones de la cantidad solicitada. ¿Dónde hemos utilizado que el pedido cabe en el inventario? Hasta ahora en ninguna parte. Lo necesitamos para demostrar que `s − q ≥ 0`. Y `h + q` se mantiene no negativo porque la reserva añade una cantidad positiva.

Acabamos de separar dos propiedades que es fácil confundir. Mover unidades entre dos cuentas conserva el total incluso cuando dejamos una cuenta en negativo. Para una tienda sin venta bajo pedido necesitamos las dos condiciones.

## Cómo convertir la demostración en una búsqueda

En el laboratorio de concurrencia podíamos enumerar seis órdenes de ejecución. Aquí las variables representan enteros sin un máximo fijado. Un bucle que compruebe todas las cantidades hasta un millón dejaría abierta la pregunta para el siguiente número.

Probemos a formular el problema al revés. ¿Existe algún estado inicial válido y alguna cantidad permitida que produzcan un estado final inválido?

```text
I(s, h, n) ∧ q > 0 ∧ q ≤ s ∧ ¬I(s', h', n)
```

El símbolo `¬` niega la afirmación que viene después. Si encontramos valores que hacen cierta toda la expresión, tenemos un contraejemplo. Si se establece que esa combinación es imposible, la transición conserva la propiedad para todas las entradas cubiertas por esos supuestos.

Un problema de **satisfacibilidad** pregunta si hay una asignación de valores que haga cierta una fórmula. En SAT trabajamos con variables booleanas. En SMT (_satisfiability modulo theories_) podemos expresar además relaciones con significado definido en teorías como la aritmética de enteros o los vectores de bits.

Z3 recibe las restricciones de la fórmula. Puede combinar la búsqueda entre alternativas lógicas con procedimientos especializados para comprobar si las relaciones aritméticas son compatibles. Por ejemplo, al explorar `s' < 0` tendría que hacer compatibles `q > s` y `q ≤ s`. Descartar esa contradicción elimina toda una familia de posibles valores. La [introducción a la programación con Z3](https://theory.stanford.edu/~nikolaj/programmingz3.html) desarrolla los mecanismos internos con otros ejemplos.

## Leer el resultado según la pregunta

En el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/verification-driven-engineering) encontrarás el [código y las pruebas de esta entrega](https://github.com/luckys/luisrc-blog-examples/blob/main/posts/es/vde-07/README.md). Abre `packages/verification-driven-engineering/` en la terminal.

El laboratorio utiliza C++17 y la API de Z3. En Debian o Ubuntu necesitas un compilador como `g++` y las cabeceras y la biblioteca de desarrollo de Z3 (`libz3-dev`). Estos comandos compilan el ejemplo y ejecutan las seis consultas.

```bash
g++ -std=c++17 -Wall -Wextra -pedantic stock.cpp -lz3 -o stock
./stock
```

En `stock.cpp` las expresiones siguientes construyen el modelo. `ctx` es el contexto de Z3 definido al principio de `main`.

```cpp
const auto stock = ctx.int_const("s");
const auto qty = ctx.int_const("q");
const auto held = ctx.int_const("h");
const auto initial = ctx.int_const("n");
const auto invariant = stock >= 0 && held >= 0 && stock + held == initial;
const auto accepted = invariant && qty > 0 && qty <= stock;
const auto left = stock - qty;
const auto next = held + qty;
```

Aquí `stock` representa un símbolo dentro de la fórmula. El operador de resta construye una expresión que Z3 podrá analizar. Todavía no hemos elegido cuántos libros hay en el almacén.

La función `check` crea un solver para cada consulta, fija cinco segundos de límite y compara la respuesta con la prevista. `sat` significa que se puede satisfacer la fórmula. `unsat` significa que es insatisfacible. Si la herramienta devuelve `unknown`, conservamos la incertidumbre y el programa avisa de que falta una respuesta.

<div class="overflow-x-auto" role="region" aria-label="Tabla 2 · Una resta con ocho bits" tabindex="0">

| Pregunta sobre enteros | Resultado observado con Z3 4.8.12 | Qué aprendemos |
|---|---|---|
| ¿Hay un pedido válido que agote el stock? | `sat` | La frontera es alcanzable |
| ¿Puede una reserva aceptada romper el invariante? | `unsat` | El paso conserva la propiedad |
| ¿Puede un descuento duplicado romper la suma? | `sat` | La propiedad es sensible a ese error |

</div>

La primera consulta protege contra un fallo curioso. Añade a las condiciones de aceptación el requisito de que `q > s` sin quitar `q ≤ s`. Volveremos a obtener `unsat` al buscar una violación porque ningún pedido puede aceptarse. Habríamos demostrado algo sobre un camino imposible. Es un caso de **vacuidad**. Probar que podemos alcanzar al menos una situación relevante ayuda a descubrirlo.

El tercer ensayo es otro control. Si descontamos dos veces y reservamos una, con una unidad disponible y otra solicitada la suma deja de cuadrar. Puedes pedir a Z3 que muestre un ejemplo añadiendo `if (result == z3::sat) std::cout << solver.get_model();` justo después de llamar a `solver.check()`. Puede encontrar valores distintos de los que acabamos de utilizar.

## Una identidad cierta en ocho bits

Volvamos al cero inicial. Ocho bits permiten distinguir 256 patrones. Al interpretarlos sin signo, representan los valores de cero a 255. En la [aritmética de vectores de bits](https://microsoft.github.io/z3guide/docs/theories/Bitvectors/) de ancho fijo, la operación conserva los bits inferiores del resultado. Restar uno a cero deja los ocho bits a uno. Sumarle uno genera un acarreo que ya no cabe.

<a href="/assets/visuals/vde/verificacion-formal-inventario-z3.svg"><img src="/assets/visuals/vde/verificacion-formal-inventario-z3.svg" width="880" height="510" loading="lazy" alt="En ocho bits, restar uno a cero produce 11111111. Al sumar uno, el noveno bit se pierde. Ampliar antes de sumar permite observar 256 frente al cero inicial." style="max-width:100%;height:auto" /></a>

<iframe src="/assets/interactive/vde/index.html?lab=7" title="Compara la suma modular y la ampliada" loading="lazy" width="100%" height="475" style="border:1px solid #64748b;border-radius:12px;max-width:100%"></iframe>

Para distinguir lo que está ocurriendo podemos ampliar cada operando en un bit antes de sumar. La suma de dos cantidades de ocho bits nunca supera 510, que cabe en nueve. Si ampliamos después de la suma llegamos tarde, porque el resultado modular ya ha perdido el acarreo.

En `stock.cpp`, `z3::zext(out, 1)` añade un cero a la izquierda sin cambiar la interpretación sin signo. Las tres últimas consultas producen estos resultados.

<div class="overflow-x-auto" role="region" aria-label="Tabla 3 · Una resta con ocho bits" tabindex="0">

| Pregunta sobre vectores de bits | Resultado |
|---|---|
| ¿Puede fallar `(s − q) + q = s` usando ocho bits en todo el cálculo? | `unsat` |
| Con cero y uno, ¿puede cumplirse la identidad y fallar la suma ampliada? | `sat` |
| Con `0 < q ≤ s` sin signo, ¿puede fallar la suma ampliada? | `unsat` |

</div>

Hemos elegido explícitamente una semántica modular. Un lenguaje o una operación con comprobación de desbordamiento podría señalar un error en lugar de producir 255. Para aplicar el resultado al código hay que identificar qué operación se ejecuta realmente.

## Del paso matemático a la tienda

Si arrancamos con `s = n`, `h = 0` y `n ≥ 0`, el invariante se cumple. Si cada reserva válida lo conserva y los rechazos dejan intactas las cantidades, podemos razonar por inducción sobre cualquier secuencia finita de esos pasos. Esto depende de que hayamos descrito todas las transiciones que cambian el inventario.

En la tienda la cantidad comprometida se obtiene sumando filas. Tendríamos que justificar que cada fila representa una intención distinta, que la reserva y el descuento se confirman juntos y que los límites numéricos de la base de datos permiten almacenar los resultados. El defecto de [restar siempre uno](/posts/todas-las-pruebas-pasan-software-incorrecto) puede convivir con una demostración impecable de la fórmula correcta. La implementación estaría ejecutando otra transición.

Te propongo una última variante. Sustituye `left` por `stock` y `next` por `held`, dejando ambas cantidades intactas. La consulta de conservación seguirá sin encontrar una violación. Añade ahora al éxito la condición `next - held == qty` y busca un caso donde falle. Acabas de dar una razón precisa para exigir que una reserva aceptada produzca un efecto.

En una operación tan pequeña, la deducción en papel probablemente sea suficiente para muchos equipos. El solver me resulta especialmente útil al cambiar los supuestos y repetir las consultas. La decisión que queda pendiente es cuándo hace falta volver a ejecutarlas. ¿Qué pasaría si mañana actualizáramos SQLite sin tocar una sola fórmula?

---

**VDE en pruebas · 07 de 10**

Anterior · [El cliente ha pagado, pero nuestra aplicación no lo sabe](/posts/pagos-reintentos-respuesta-perdida)

Siguiente · [¿Cuándo debemos volver a ejecutar una prueba después de un cambio?](/posts/integracion-continua-vigencia-pruebas)
