---
id: P027-LOCAL-IDENTITY
title: 'Una identidad OIDC no es una dirección de correo'
published: 2026-12-08T05:00:00Z
locale: es
translationKey: oidc-issuer-sub-local-account
slug: oidc-identidad-local-issuer-sub-cuentas
draft: true
status: draft
level: intermedio
prerequisites: [P027]
description: 'Asocia identidades federadas con cuentas locales mediante issuer y subject sin unir automáticamente cuentas por correo.'
author: 'Luis Ramírez Calle'
series: 'Diseño de APIs y seguridad web: contratos, identidad y permisos'
tags: [oidc, identidad, autenticacion, cuentas]
---

Una persona cambia de correo y, al volver a entrar, la aplicación crea una cuenta nueva. En otro caso, dos proveedores diferentes entregan el mismo identificador de sujeto y la aplicación los confunde. Ambos errores pueden aparecer después de completar correctamente un flujo de autenticación: el problema está en cómo asociamos el resultado con una cuenta local.

La [entrega de OAuth y OIDC](/posts/oauth-oidc-authorization-code-pkce) termina con una identidad validada y una sesión local. Aquí examinamos el paso intermedio: qué clave usamos para encontrar la cuenta y por qué vincular identidades diferentes requiere una decisión adicional.

## El sujeto tiene significado dentro de un emisor

En OpenID Connect, `iss` identifica al emisor y `sub` identifica al sujeto en el ámbito definido por ese emisor. [OIDC Core, sección 5.7](https://openid.net/specs/openid-connect-core-1_0.html#ClaimStability), establece que la pareja `iss` y `sub` es el identificador estable en el que puede basarse el cliente. El correo, el nombre o el nombre de usuario pueden cambiar o reutilizarse.

El laboratorio recibe cuatro conjuntos de claims ficticios, **después** de una validación que aquí damos por supuesta:

| Paso | Emisor | Sujeto | Correo | Cuenta local |
| --- | --- | --- | --- | --- |
| Primer acceso | A | `user-7` | antiguo | 1 |
| Cambia el correo | A | `user-7` | nuevo | 1 |
| Otro emisor | B | `user-7` | nuevo | 2 |
| Otro sujeto | A | `user-8` | nuevo | 3 |

Un mismo `sub` con otro emisor no es la misma clave. Tampoco un correo coincidente demuestra que dos identidades deban compartir cuenta. El ejemplo crea cuentas separadas en esos casos: podría tratarse de una misma persona, pero la aplicación no dispone de evidencia suficiente para deducirlo solo de esos atributos.

```text
identidad validada (issuer, subject) ──→ asociación ──→ cuenta local
                  email ───────────────→ dato de perfil mutable
```

[Observa los cuatro pasos](/assets/interactive/oidc-identidad-local/explorer.html). El visor muestra resultados archivados de SQLite con datos ficticios. No conecta con un proveedor ni autentica a una persona.

## Separar cuentas locales de identidades externas

El esquema del experimento mantiene una tabla `accounts` y otra `identities`. La segunda guarda `issuer`, `subject`, correo y el ID de la cuenta local. Una clave primaria compuesta impide que la misma pareja se registre dos veces en esa base:

```sql
CREATE TABLE identities (
    issuer TEXT NOT NULL COLLATE BINARY,
    subject TEXT NOT NULL COLLATE BINARY,
    email TEXT,
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    PRIMARY KEY (issuer, subject)
);
```

La búsqueda utiliza ambos valores como parámetros. Si encuentra la pareja, mantiene la cuenta y actualiza el correo de perfil. Si no la encuentra, crea una cuenta nueva y la asociación dentro de la misma transacción del ejemplo. `COLLATE BINARY` conserva la comparación exacta que hemos elegido para los valores almacenados: `User` y `user` son sujetos distintos en la prueba. No transformamos el `sub` a minúsculas ni normalizamos el emisor de forma arbitraria.

El campo `email` es información de perfil, no una clave única. En este experimento, recibir `None` también sustituye el valor almacenado por `NULL`; un producto debe decidir por separado si la ausencia de un claim significa borrar, conservar o volver a consultar el dato. Tampoco interpretamos `email_verified`: incluso un correo verificado necesita una política de confianza y vinculación, y no es una prueba universal de que dos cuentas pertenezcan a la misma persona.

## Vincular dos identidades requiere un flujo propio

Puede ser útil que una cuenta local tenga varias identidades externas. Pero convertir dos registros en una sola cuenta cambia quién puede acceder a sus datos. Un diseño real necesita definir cómo demostrar el control de la cuenta existente y de la nueva identidad, qué consentimiento o revisión exige, cómo resolver conflictos y cómo auditar y deshacer la vinculación.

No implementamos ese flujo. La tabla permite conceptualmente que varias filas apunten a una cuenta, pero el código del laboratorio solo crea una cuenta nueva para cada pareja desconocida; no une registros automáticamente. Tampoco implementa desvinculación ni recuperación de cuenta.

Los identificadores **pairwise** añaden una consideración de migración: un mismo proveedor puede ofrecer sujetos diferentes para distintos sectores de clientes. No debemos suponer que cambiar de registro de aplicación permitirá reconocer al mismo usuario comparando `sub` sin estudiar la política del proveedor y su procedimiento de migración. La [sección 8 de OIDC Core](https://openid.net/specs/openid-connect-core-1_0.html#SubjectIDTypes) describe los tipos público y pairwise.

## La asociación solo empieza después de validar la identidad

El código recibe strings preparados para el experimento. No descubre proveedores, no valida tokens, no comprueba audiencia ni inicia sesión. No es seguro pasarle directamente claims obtenidos de una fuente no confiable y tratar el resultado como autenticación; esas comprobaciones pertenecen al cliente OIDC y a la configuración del proveedor de confianza.

También es una demostración con una sola conexión SQLite en memoria. La restricción de unicidad documenta un invariante útil, pero las pruebas no cubren dos procesos creando simultáneamente la misma identidad, recuperación ante conflictos o persistencia. En producción hay que diseñar la transacción, el tratamiento de conflictos y el ciclo de vida de los datos para el almacén elegido.

## Ejecutar los casos

[Descarga el laboratorio](/assets/laboratorios/oidc-identidad-local.zip) y ejecuta desde la raíz de la extracción con Python 3.12 o posterior:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s examples/oidc-identidad-local -p 'test_*.py'
PYTHONDONTWRITEBYTECODE=1 python3 examples/oidc-identidad-local/run.py
```

Las pruebas comprueban cambio de correo, colisión de `sub` entre emisores, correo compartido por sujetos distintos y comparación exacta. La traza usa identificadores locales secuenciales solo para mostrar el resultado; no son identificadores de usuarios reales. Otra prueba del blog comprueba que la salida archivada coincide con el laboratorio.

Como ejercicio, diseña un contrato para vincular una segunda identidad a una cuenta ya autenticada. Escribe qué ocurre si la identidad nueva ya está vinculada a otra cuenta y qué debe quedar registrado antes de permitir el cambio.

Fuentes: [OpenID Connect Core, estabilidad de claims](https://openid.net/specs/openid-connect-core-1_0.html#ClaimStability) y [tipos de identificador de sujeto](https://openid.net/specs/openid-connect-core-1_0.html#SubjectIDTypes), consultadas el 23 de diciembre de 2026.
