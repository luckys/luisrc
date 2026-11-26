---
id: "P131-SANDBOX"
title: "Lanzar una aplicación SMART y leer observaciones en un sandbox FHIR"
published: "2026-11-26T16:00:00Z"
locale: "es"
translationKey: "smart-fhir-sandbox-launch-pkce-observations"
slug: "smart-fhir-sandbox-lanzamiento-pkce-observaciones"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["P027", "P129", "P131-SCOPES"]
description: "Ejecuta un lanzamiento SMART automatizado contra un sandbox público con datos sintéticos y observa la concesión y el resultado FHIR."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "fhir", "oauth", "testing"]
---

Una aplicación puede pedir `patient/Observation.rs`, pero hasta completar el lanzamiento no sabe qué permisos y qué paciente recibirá. Para probar el recorrido completo necesitamos un servidor de autorización y un servidor FHIR, no solo una función que compare cadenas.

En la [entrega anterior](/posts/smart-fhir-lanzamiento-scopes-contexto) explicamos scopes y contexto. Ahora ejecutaremos una solicitud real contra el **sandbox público de SMART Health IT**, con un paciente sintético. El entorno se configura para omitir las pantallas de login y consentimiento: eso permite automatizar la prueba, pero no demuestra una interacción humana ni el comportamiento de un EHR de producción.

## Qué vamos a probar

El cliente solicita `launch/patient patient/Observation.rs` y utiliza **Authorization Code con PKCE S256**. Tras recibir el código, verifica el `state`, lo canjea y consulta una página de observaciones del paciente concedido.

```text
Cliente de prueba                 Sandbox SMART / FHIR
       │                                     │
       ├── descubrir configuración ─────────►│
       ├── autorización + state + PKCE ─────►│
       │◄── redirección con código ──────────┤
       ├── comprobar destino y state         │
       ├── canjear código + verifier ───────►│
       │◄── token + scope + paciente ────────┤
       ├── buscar Observation del paciente ──►│
       │◄── Bundle con datos sintéticos ─────┤
       └── comprobar tipo y sujeto           │
```

La redirección configurada apunta a loopback. El script **intercepta la respuesta HTTP 302** y analiza su cabecera `Location`; no abre un navegador ni ejecuta un servidor que reciba el callback. Tampoco utiliza OIDC ni solicita identidad del usuario. La [guía oficial de lanzamiento SMART 2.2](https://hl7.org/fhir/smart-app-launch/STU2.2/app-launch.html) describe el flujo completo y sus requisitos.

## Configurar un entorno de prueba acotado

El [SMART App Launcher](https://docs.smarthealthit.org/) proporciona un entorno público para desarrollar aplicaciones. Nuestro script utiliza una configuración específica del sandbox que selecciona un paciente sintético conocido, habilita PKCE y omite las pantallas interactivas. Esa codificación de opciones pertenece al sandbox: no es un requisito general de SMART ni debe copiarse como configuración de un EHR real.

El script consulta `.well-known/smart-configuration` y comprueba que los endpoints de autorización y token pertenecen al host y ruta esperados para este entorno. La URL de audiencia es la base FHIR del lanzamiento. Solo se solicita acceso de paciente para `Observation`; no se solicita escritura ni acceso sin conexión.

El código completo está en el [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records). La función de PKCE y la comprobación de la redirección son estas:

```python
import base64
import hashlib
import urllib.parse


def challenge_for(verifier):
    return base64.urlsafe_b64encode(hashlib.sha256(verifier.encode('ascii')).digest()).decode('ascii').rstrip('=')


def parse_callback(location, expected, state):
    actual = urllib.parse.urlsplit(location)
    target = urllib.parse.urlsplit(expected)
    if (actual.scheme, actual.netloc, actual.path, actual.fragment) != (target.scheme, target.netloc, target.path, ''):
        raise ValueError('unexpected callback')
    query = urllib.parse.parse_qs(actual.query, keep_blank_values=True)
    if 'error' in query or query.get('state') != [state] or len(query.get('code', [])) != 1 or not query['code'][0]:
        raise ValueError('invalid callback response')
    return query['code'][0]
```

El laboratorio genera `verifier` y `state` aleatorios, los mantiene en memoria y no imprime el código, el token ni el contenido de los recursos. Al recibir la respuesta del token comprueba el paciente y los scopes concedidos antes de consultar FHIR. Tras la búsqueda, comprueba que cada entrada recibida sea una `Observation` cuyo `subject` corresponda al paciente solicitado.

## Ejecutar el laboratorio

Con Python 3.10 o posterior, desde la raíz del repositorio de ejemplos:

```bash
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
python3 packages/clinical-records/smart_sandbox.py
```

Las pruebas unitarias no usan red: verifican, entre otras cosas, un vector conocido de PKCE y el rechazo de un `state` incorrecto, códigos duplicados o un destino distinto. El segundo comando sí necesita conexión a Internet y depende de que el sandbox y el paciente sintético sigan disponibles.

En una ejecución observamos este resultado agregado:

```json
{
  "state_verified": true,
  "patient_context_matches": true,
  "granted_scopes": "launch/patient patient/Observation.rs",
  "fhir_status": 200,
  "resource_type": "Bundle",
  "observations_checked": 1
}
```

La [captura guardada](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/fixtures/smart-sandbox-run.v1.json) contiene solo esos campos. El `200` y una observación devuelta prueban que esa solicitud concreta funcionó en ese momento; no demuestran que todas las búsquedas estén autorizadas correctamente ni que otro paciente esté protegido. El número de entradas puede cambiar en futuras ejecuciones.

## Qué queda fuera de esta prueba

Este cliente es deliberadamente específico del sandbox. No implementa un registro de aplicación real, una interfaz de consentimiento, renovación o revocación de tokens, validación de identidad OIDC, ni pruebas de acceso a otro paciente. El servidor de recursos es quien debe aplicar la autorización; comprobar el sujeto en la respuesta ayuda a detectar una inconsistencia en este caso, pero no reemplaza esa protección.

En una integración de producción habría que usar una biblioteca y una configuración acordes con el proveedor, proteger los tokens, validar el flujo completo y probar denegaciones, concesiones parciales, caducidad y políticas por recurso. También hay que revisar privacidad y retención de datos antes de conectar un EHR real.

Como siguiente ejercicio, modifica una copia de la prueba unitaria para enviar un `state` diferente y comprueba que el cliente rechaza la respuesta antes del canje. Después diseña una prueba autorizada para verificar el aislamiento entre dos pacientes sintéticos del entorno, sin asumir que un resultado vacío equivale siempre a una denegación.
