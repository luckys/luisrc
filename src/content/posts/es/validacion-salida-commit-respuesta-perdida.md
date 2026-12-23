---
id: P022-OUTPUT-TRANSACTION
title: 'Validar la respuesta no deshace una reserva ya confirmada'
published: 2026-12-08T01:00:00Z
locale: es
translationKey: output-validation-commit-lost-response
slug: validacion-salida-commit-respuesta-perdida
draft: true
status: draft
level: avanzado
prerequisites: [P022, API-VALIDATION-ZOD]
description: 'Compara un error de validación antes y después del commit con una respuesta perdida tras confirmar una reserva.'
author: 'Luis Ramírez Calle'
series: 'Diseño de APIs y seguridad web: contratos, identidad y permisos'
tags: [api, validacion, transacciones, sqlite, fiabilidad]
---

El servidor descuenta una unidad de stock, construye una respuesta inválida y devuelve un error. El cliente no recibe una confirmación de reserva. Sin embargo, la base de datos puede haber confirmado el cambio antes de detectar el defecto.

La [validación de salida con Zod](/posts/validacion-zod-contratos-errores-runtime) ya distingue un error del servidor de una entrada inválida. Ahora vamos a observar otra frontera: cuándo se confirma el efecto y qué puede deshacer una transacción. El experimento utiliza SQLite en memoria; los errores del DTO y la pérdida de respuesta son fallos inyectados, no incidentes reales.

## El orden de las operaciones cambia el estado que queda

Partimos de tres unidades y reservamos una. El laboratorio ejecuta cuatro escenarios independientes, cada uno con una base nueva:

| Escenario | Orden relevante | Resultado observado | Stock al final |
| --- | --- | --- | --- |
| Salida inválida después de confirmar | Actualizar → commit → validar | Error de salida | 2 |
| Salida inválida antes de confirmar | Actualizar → validar → rollback | Error de salida | 3 |
| Respuesta perdida después de confirmar | Actualizar → validar → commit → pérdida simulada | Sin respuesta | 2 |
| Operación normal | Actualizar → validar → commit → respuesta simulada | Respuesta correcta | 2 |

El error se inyecta construyendo `reserved: 0`, aunque el contrato de este experimento exige un entero positivo. No estamos afirmando que el ejemplo anterior de Zod genere ese DTO con datos válidos. Queremos forzar un defecto interno para observar qué ocurre cuando la validación falla en cada punto.

```text
antes del commit                         después del commit
    │                                          │
UPDATE → construir DTO → validar → COMMIT → enviar respuesta
                            │                      │
                            └─ error: ROLLBACK     └─ respuesta perdida:
                               revierte SQLite        no deshace el COMMIT
```

[Abre el visor de las cuatro trazas](/assets/interactive/validacion-salida-transaccion/explorer.html). Muestra resultados archivados del programa Python; cambiar de caso no ejecuta SQLite en el navegador.

## Validar antes del commit protege ese cambio de base de datos

En el caso que valida antes de confirmar, la secuencia central es esta:

```python
db.execute('BEGIN')
try:
    db.execute('UPDATE inventory SET stock = stock - 1 WHERE sku = ?', ('BOOK',))
    output = {'reserved': 0}  # defecto inyectado
    validate_output(output)   # lanza ValueError
    db.execute('COMMIT')
except ValueError:
    if db.in_transaction:
        db.execute('ROLLBACK')
```

En el laboratorio completo se crea primero la tabla, se registra cada paso y se consulta el stock después del manejo del error. Como la validación falla antes de `COMMIT`, el `ROLLBACK` revierte el `UPDATE`: la consulta devuelve tres unidades. La conexión utiliza `isolation_level=None` y sentencias SQL explícitas para mostrar claramente los límites de la transacción; la [documentación de sqlite3](https://docs.python.org/3/library/sqlite3.html#transaction-control) distingue este control del resto de opciones de gestión de transacciones.

Cuando el código confirma antes de validar, `db.in_transaction` ya es falso. No hay transacción pendiente que revertir y la consulta devuelve dos. Lanzar una excepción o responder con un error no viaja atrás en el tiempo para deshacer un commit ya terminado.

En una API real, un fallo al construir la salida es responsabilidad del servidor y puede traducirse a un 500 genérico. El experimento solo devuelve la etiqueta interna `error_salida`; no levanta HTTP ni demuestra cómo se enviaría ese código. Tampoco implementa el servidor de reservas de la entrega de Zod: es un modelo separado para aislar el orden de las operaciones.

## La respuesta puede perderse incluso si la transacción terminó bien

El tercer caso valida un DTO correcto y confirma el cambio. Después devuelve `sin_respuesta` para simular una desconexión ocurrida antes de que el cliente conozca el resultado. SQLite conserva dos unidades mientras vive esa base en memoria. El cliente, en cambio, no puede deducir a partir del silencio si el servidor confirmó o si falló antes de hacerlo.

Validar antes del commit reduce una clase concreta de errores: el DTO inválido que podemos detectar dentro de la transacción. No elimina la ventana posterior al commit, cuando la respuesta aún puede perderse, ni demuestra que el cliente la haya procesado. Si se reintenta una operación que crea efectos, el contrato necesita una estrategia de reconciliación o deduplicación apropiada; un reintento sin más puede producir un segundo efecto.

Un identificador de operación persistido junto con la reserva puede ayudar a consultar o reconocer un resultado anterior. Diseñarlo bien requiere definir el ámbito de la clave, qué ocurre cuando se reutiliza con otro contenido y cómo se coordinan peticiones concurrentes. Este experimento no implementa idempotency keys ni prueba esas garantías.

## Una transacción local no revierte servicios externos

El rollback cubre los cambios de la transacción de SQLite, no un email ya enviado, un cobro externo ni una llamada a otro servicio. Validar o hacer llamadas de red dentro de una transacción larga también puede mantener bloqueos y recursos ocupados. Elegir el límite exige equilibrar consistencia, latencia y mecanismos de recuperación; no basta con envolver arbitrariamente todo el flujo en `BEGIN`.

Aquí solo hay una conexión, una fila y una operación controlada. El `UPDATE` no es una implementación completa de reserva: no comprueba disponibilidad, autorización, conflictos entre procesos ni concurrencia. Una base `:memory:` tampoco demuestra persistencia después de cerrar el proceso. Las pruebas observan el estado antes de cerrar cada conexión.

## Reproducir la diferencia

[Descarga el laboratorio](/assets/laboratorios/validacion-salida-transaccion.zip) y, desde la raíz de la extracción con Python 3.12 o posterior, ejecuta:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/validacion-salida-transaccion -p 'test_*.py'
PYTHONDONTWRITEBYTECODE=1 python3 examples/validacion-salida-transaccion/run.py
```

Las cuatro pruebas comprueban los resultados, las cantidades y si aparecen `commit` o `rollback` cuando corresponde. El segundo comando imprime las trazas en JSON. Para ampliar el ejercicio, sustituye la pérdida simulada por un fallo de transporte real y define cómo un cliente recuperaría el resultado sin volver a reservar.

Fuentes: [documentación de transacciones de Python sqlite3](https://docs.python.org/3/library/sqlite3.html#transaction-control) y [transacciones de SQLite](https://www.sqlite.org/lang_transaction.html), consultadas el 23 de diciembre de 2026.
