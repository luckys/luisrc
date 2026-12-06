---
id: P012-STATE
title: 'Programación imperativa y funcional: dónde vive el estado y qué cambia'
published: 2026-12-06T10:00:00Z
locale: es
translationKey: programming-paradigms-state-pure-functions
slug: paradigmas-programacion-estado-funciones-puras
draft: true
status: draft
level: inicial
prerequisites: []
description: 'Compara estado mutable, funciones puras y efectos con una regla de carrito implementada y probada en JavaScript.'
author: 'Luis Ramírez Calle'
series: 'Paradigmas y diseño de código'
tags: [javascript, fundamentos, programacion-funcional]
---

Un carrito recibe varios precios y aplica un descuento cuando alcanza 100 euros. Es una regla pequeña, pero basta para plantear una decisión habitual: ¿una función calcula el resultado a partir de los datos o un objeto mantiene el carrito y cambia a medida que añadimos productos?

Ambas opciones pueden ser claras y comprobables. Para compararlas, vamos a usar una regla explícita: cada línea contiene un precio en céntimos enteros no negativos; si el subtotal es al menos 10 000 céntimos, se descuenta el 10 %, redondeado hacia abajo a céntimos. Un carrito vacío es inválido. El ejemplo no contempla impuestos, cantidades ni otras divisas.

## El estado cambia aunque no lo guardemos en una base de datos

El **estado** es la información que necesitamos para describir una situación en un momento dado. En el carrito son sus líneas. Si añadimos una nueva, el estado cambia y el siguiente cálculo puede devolver otro total.

Una implementación imperativa describe pasos: validar, recorrer los precios, acumular y aplicar la condición. El [laboratorio](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/programming-paradigms/cart.mjs) contiene esta versión; `validate` comprueba las entradas y que la suma sea un entero seguro:

```js
export function totalImperative(lines) {
  validate(lines);
  let total = 0;
  for (const cents of lines) total += cents;
  if (total >= 10000) total -= Math.floor(total / 10);
  return total;
}
```

La variable `total` cambia dentro de la función. Eso no modifica `lines` ni crea necesariamente un efecto observable desde fuera: la mutación está limitada al cálculo. Usar un bucle no impide escribir código fácil de probar.

```text
[5000, 5000] ── sumar ──> 10000 ── descuento de 1000 ──> 9000
                  céntimos          céntimos             céntimos
```

El entero en céntimos evita algunos problemas de representación de importes decimales en coma flotante, pero no resuelve automáticamente divisas, impuestos, desbordamientos o reglas de redondeo. La validación del ejemplo rechaza sumas que no son enteros seguros en JavaScript.

## Una función pura hace explícitas sus entradas

En el enfoque funcional se suele favorecer la composición de funciones y el control de los efectos. Una función es **pura** si, para las mismas entradas, produce el mismo resultado observable y no provoca efectos observables fuera de ella. También debe comportarse de forma consistente ante entradas inválidas: en el laboratorio lanza siempre un `RangeError` para esos casos.

```js
export function totalFunctional(lines) {
  const subtotal = validate(lines);
  return subtotal >= 10000 ? subtotal - Math.floor(subtotal / 10) : subtotal;
}
```

Aquí `validate` comprueba los precios y devuelve el subtotal mediante `reduce`. Con `[5000, 5000]`, ambas funciones devuelven `9000` sin modificar el array recibido. Pasar el mismo array con otros contenidos no cuenta como pasar la misma entrada, aunque la referencia sea la misma.

No basta con escribir `const` para lograr inmutabilidad: `const` impide reasignar una variable, pero no bloquea cambios en las propiedades de un objeto al que apunta. Además, una copia superficial como `[...lines]` copia las referencias de sus elementos; si estos fueran objetos mutables, todavía podrían compartirse.

## Efectos: necesarios, pero conviene saber dónde ocurren

Leer una hora del sistema, consultar una base de datos o enviar un mensaje introduce dependencias o efectos externos. Un programa útil necesita interactuar con su entorno. Separar esas operaciones del cálculo permite probar la regla con datos concretos y comprobar las integraciones por separado.

```text
Leer datos externos ──> validar ──> calcular total ──> guardar o mostrar
     efecto              frontera      regla pura          efecto
```

Esta separación no convierte automáticamente toda la aplicación en funcional. Tampoco significa que los efectos sean errores. Por ejemplo, guardar un pedido es precisamente el objetivo de algunas operaciones; lo importante es poder localizar y comprobar ese comportamiento.

Una **closure** es una función junto con el acceso a su entorno léxico. Puede servir para configurar una regla, pero no garantiza pureza: si captura una variable mutable o consulta un recurso externo, el resultado puede depender de algo más que sus argumentos. La [guía de closures de MDN](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Closures) muestra cómo funciona ese acceso.

## Probar la regla y sus límites

Clona el repositorio de ejemplos y ejecuta:

```bash
cd packages/programming-paradigms
node --test cart.test.mjs
```

Las pruebas comprueban `9999`, `10000` y `10001` céntimos, entradas inválidas y que las funciones no modifiquen el array. En la ejecución local pasaron cinco pruebas, incluida la del objeto que veremos a continuación. El laboratorio no mide rendimiento ni representa un sistema de pagos.

Como ejercicio, cambia el umbral y escribe primero una prueba para el valor inmediatamente anterior y otra para el valor exacto. Después continúa con [encapsulación, objetos y composición](/posts/paradigmas-objetos-encapsulacion-composicion), donde el carrito conserva sus líneas entre operaciones.
