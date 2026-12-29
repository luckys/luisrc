---
id: "P131-SCOPES"
title: "SMART on FHIR: scopes, paciente en contexto y límites de acceso"
published: "2026-11-26T15:00:00Z"
locale: "es"
translationKey: "smart-fhir-launch-scopes-context"
slug: "smart-fhir-lanzamiento-scopes-contexto"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["P027", "P129"]
description: "Comprende el lanzamiento SMART, los scopes y el contexto de paciente antes de conectar una aplicación a un servidor FHIR."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "fhir", "oauth", "security"]
---

Una aplicación necesita mostrar las observaciones de la persona que un profesional tiene abierta en su historia clínica. Conseguir un token no significa que la aplicación pueda leer cualquier recurso de cualquier paciente: el permiso concedido y el contexto deben limitar la solicitud.

En la [introducción a FHIR R4](/posts/fhir-r4-recursos-referencias-caso-ficticio) modelamos recursos sin controlar su acceso. Ahora veremos cómo **SMART App Launch** utiliza OAuth para negociar permisos y contexto. El laboratorio de esta entrega es una política simulada; no conecta a un EHR ni valida tokens reales.

## Qué sucede durante un lanzamiento SMART

SMART App Launch define formas de lanzar una aplicación y autorizar su acceso a recursos FHIR. Un lanzamiento puede comenzar dentro del EHR, que proporciona información inicial de lanzamiento, o fuera de él, donde la aplicación necesita solicitar el contexto pertinente.

```text
EHR / persona usuaria ──► aplicación
                              │
                              ▼
                descubrir configuración SMART
                              │
                              ▼
         servidor de autorización: petición + scopes + PKCE
                              │
                        autorización
                              │
                              ▼
              código ──► canje ──► token + contexto concedido
                                        │
                                        ▼
                           petición al servidor FHIR
                                        │
                           servidor verifica acceso
```

La aplicación descubre los endpoints a través de la configuración SMART del servidor FHIR y sigue el flujo de autorización que corresponda. El parámetro `aud` de la petición de autorización identifica la URL base del servidor FHIR al que se solicita acceso. No hay que confundirlo sin más con un campo de un token concreto: SMART no obliga a que todos los access tokens tengan formato JWT ni a que el cliente los interprete por su cuenta.

El código de autorización se canjea con **PKCE** y deben comprobarse las protecciones del flujo, incluido `state` y la URI de redirección. Si se solicita identidad mediante **OpenID Connect**, la validación del ID token añade requisitos propios, como emisor, audiencia, firma y `nonce` cuando corresponda. La guía oficial describe el [lanzamiento SMART 2.2](https://hl7.org/fhir/smart-app-launch/STU2.2/app-launch.html); el artículo sobre [OAuth, OIDC y PKCE](/posts/oauth-oidc-authorization-code-pkce) explica sus fundamentos.

## Scopes solicitados no son permisos concedidos

Una aplicación que solo necesita leer y buscar observaciones del paciente en contexto podría solicitar `patient/Observation.rs`. En SMART v2, `r` corresponde a lectura individual y `s` a búsqueda. El servidor puede conceder menos permisos que los solicitados, denegar la solicitud o aplicar restricciones adicionales; la aplicación debe usar la concesión efectiva y manejar errores y resultados filtrados.

| Elemento | Función |
| --- | --- |
| `patient/Observation.rs` | Solicita lectura y búsqueda de `Observation` en el contexto de un paciente. |
| `launch/patient` | Solicita contexto de paciente en un lanzamiento independiente. |
| `launch` | Se utiliza para solicitar contexto en el lanzamiento desde el EHR. |
| `openid fhirUser` | Solicita información de identidad del usuario mediante OIDC cuando la aplicación la necesita. |

Los scopes `patient/` se refieren al paciente en contexto; `user/` expresa acceso para recursos que el usuario autorizado puede tratar, sujeto a la política del servidor. No son intercambiables. La guía de [scopes y contexto SMART 2.2](https://hl7.org/fhir/smart-app-launch/STU2.2/scopes-and-launch-context.html) describe también variantes y reglas de compatibilidad con versiones anteriores.

El identificador `patient` que llega como contexto ayuda a construir la solicitud correcta, pero no sustituye la autorización del servidor FHIR. El servidor debe impedir que un cliente cambie el identificador para acceder a otro recurso. Un ID conocido o una referencia FHIR válida no constituyen permiso.

## Laboratorio: una política con contexto ficticio

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) contiene una función que recibe un contexto que **suponemos ya verificado**. Comprueba si una política de juguete permitiría leer una observación individual del paciente indicado:

```python
from dataclasses import dataclass


@dataclass(frozen=True)
class Context:
    audience: str
    patient: str | None
    granted_scopes: frozenset[str]
    expires_at: int


def can_read_observation(context, expected_audience, resource_patient, now):
    permitted_scopes = {'patient/Observation.r', 'patient/Observation.rs'}
    return (isinstance(context.audience, str) and bool(context.audience)
            and context.audience == expected_audience
            and isinstance(context.patient, str) and bool(context.patient)
            and context.patient == resource_patient
            and type(now) is int and type(context.expires_at) is int and now < context.expires_at
            and bool(context.granted_scopes.intersection(permitted_scopes)))
```

Las pruebas permiten el caso con `patient/Observation.rs` y el paciente correcto. Rechazan otro paciente, otra audiencia, un contexto caducado, un scope solo de búsqueda y la ausencia de paciente. Ejecuta desde la raíz del repositorio:

```bash
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

Esta función reconoce solo dos cadenas exactas de ejemplo y una operación de lectura. No implementa la gramática completa de scopes SMART, búsquedas, comodines ni las políticas del usuario o la organización. Los valores de `Context` se suministran directamente: no hay firma, introspección, comprobación de emisor ni un servidor de autorización. Por eso **no debe usarse como middleware de seguridad**.

## El paciente del recurso no lo decide el cliente

Supongamos que el contexto concedido corresponde a `p1`. El cliente solicita `Observation/o2`, que en el almacén ficticio pertenece a `p2`. Si el servidor comparase el contexto con un parámetro `patient=p1` aportado por el cliente, podría comprobar el dato equivocado: el parámetro no cambia el sujeto del recurso solicitado.

```text
Contexto supuesto verificado: p1
Solicitud: Observation/o2
                 │
                 ▼
     almacén ficticio: o2 pertenece a p2
                 │
                 ▼
       comparar p1 con p2 ──► denegar
```

El ejercicio [smart_read_demo.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/smart_read_demo.py) obtiene el paciente desde el registro local y lo pasa a `can_read_observation`. Con el mismo contexto, `o1` pertenece a `p1` y puede devolverse; `o2` pertenece a `p2` y se deniega. Un identificador inexistente produce el mismo objeto de respuesta `denied` en esta simulación. También se rechazan un scope solo de búsqueda y un contexto caducado.

```bash
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_smart_read_demo.py' -v
```

Las pruebas usan un diccionario en memoria y un contexto suministrado manualmente. El resultado idéntico no demuestra que un sistema real oculte la existencia de recursos: tiempos, registros y otros canales también pueden revelar información. El ejemplo no implementa HTTP, FHIR, validación de tokens, control transaccional ni la política completa de un EHR. En una integración real, la pertenencia del recurso debe resolverse mediante datos fiables y la autorización debe aplicarse al recurso y operación reales, junto con las demás restricciones del servidor.

## Qué debe comprobar una integración real

El servidor de recursos debe validar el token de la forma apropiada para su arquitectura y aplicar los permisos y restricciones del recurso solicitado. El cliente debe utilizar endpoints de confianza, proteger códigos y tokens, comprobar el resultado del flujo y respetar el contexto concedido. La autorización puede depender además del usuario, la organización, el paciente, el tipo de operación y políticas específicas del EHR.

No registres tokens ni contenido clínico completo por defecto. Para diagnosticar un fallo puede bastar con un identificador de correlación, la operación, el resultado y una categoría de error, protegidos de acuerdo con la política del sistema. El flujo de [privacidad de datos clínicos](/posts/privacidad-datos-clinicos-ia-rgpd-hipaa) incluye otras copias que conviene revisar.

Como ejercicio, cambia la concesión de `patient/Observation.rs` a `patient/Observation.s` y comprueba que esta política rechaza una lectura individual. Después enumera qué faltaría para probar el lanzamiento completo contra un servidor SMART y un servidor FHIR de pruebas. Las pruebas locales de esta entrega no demuestran esa integración; en la [siguiente entrega](/posts/smart-fhir-sandbox-lanzamiento-pkce-observaciones) la probaremos contra un sandbox público con datos sintéticos.
