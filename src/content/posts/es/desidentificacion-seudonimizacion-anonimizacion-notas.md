---
id: "P125-REDACTION"
title: "Ocultar datos en notas clínicas no garantiza el anonimato"
published: "2026-11-25T18:00:00Z"
locale: "es"
translationKey: "clinical-redaction-pseudonymisation-anonymisation"
slug: "desidentificacion-seudonimizacion-anonimizacion-notas"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P107", "P124"]
description: "Distingue ocultación, seudonimización y anonimización, y mide falsos negativos en un ejemplo ficticio."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "privacy", "de-identification", "security"]
---

Un programa sustituye una dirección de correo por `[OCULTO]` y el equipo concluye que ya puede compartir la nota. Al revisarla, aparece un nombre completo y un correo escrito con la palabra «arroba». La regla funcionó para una coincidencia; no encontró los demás datos.

En la [entrega anterior](/posts/privacidad-datos-clinicos-ia-rgpd-hipaa) dibujamos el flujo de una nota hacia un proveedor. Aquí examinaremos qué aporta ocultar datos, qué cambia al seudonimizar y por qué evaluar la identificación requiere algo más que detectar nombres. Todos los textos del laboratorio son inventados.

## Tres operaciones con objetivos distintos

**Ocultar** o *redact* consiste en retirar o reemplazar partes de un contenido. Puede servir para reducir la exposición, pero su eficacia depende de qué se detecta y de qué permanece en el documento y sus copias.

**Seudonimizar** transforma datos para que no puedan atribuirse a una persona sin información adicional, que debe protegerse por separado. Un token estable puede permitir relacionar registros de la misma persona sin mostrar directamente su identidad. La tabla que vincula token e identidad, y otros datos que puedan facilitar el enlace, necesitan controles propios. La seudonimización no convierte automáticamente los datos en anónimos; el [Comité Europeo de Protección de Datos](https://www.edpb.europa.eu/topics/ai-and-technology/anonymisation-pseudonymisation_en) distingue ambos conceptos.

**Anonimizar** busca que las personas no sean identificables teniendo en cuenta los medios razonablemente probables y el contexto aplicable. Evaluar esa condición exige analizar quién recibe los datos, qué información adicional puede utilizar y qué normativa corresponde. Las definiciones y obligaciones legales no se comprueban ejecutando una expresión regular.

```text
Documento original ──► detectar y ocultar fragmentos ──► documento transformado
       │                                                    │
       └── otras copias                            ¿quedan identificadores?
                                                           │
                                  ¿se puede enlazar con información externa?
```

La guía del [HHS sobre desidentificación](https://www.hhs.gov/hipaa/for-professionals/special-topics/de-identification/index.html) describe métodos previstos por HIPAA y señala que puede quedar riesgo de identificación incluso cuando se aplican correctamente. Su análisis jurídico no debe trasladarse automáticamente a otras normas o jurisdicciones.

## Un identificador indirecto también puede importar

Eliminar el nombre no elimina necesariamente la posibilidad de reconocer a alguien. Una combinación de fechas, ubicación, profesión o sucesos poco frecuentes puede distinguir a una persona cuando se cruza con información externa. El riesgo cambia según el destinatario, la disponibilidad de otras fuentes y las características del conjunto de datos.

Una métrica como la proporción de registros únicos por una combinación de atributos puede ayudar a explorar ese riesgo en una muestra. No mide por sí sola la probabilidad real de reidentificación ni demuestra anonimato: depende de los atributos elegidos y no cubre todos los ataques. Una evaluación adecuada necesita contexto y revisión especializada.

Si se usan seudónimos reversibles, separa y protege el mapa que permite recuperar identidades, limita el acceso y define su ciclo de vida. Incluso sin acceso al mapa, un destinatario podría relacionar registros usando atributos indirectos. El [ICO explica](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/data-sharing/anonymisation/pseudonymisation/) estas posibilidades al tratar la seudonimización en el contexto del Reino Unido.

## Laboratorio: una regla que deja datos sin ocultar

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) contiene dos frases ficticias. Hay cuatro fragmentos marcados manualmente como información que queremos ocultar: dos nombres y dos formas de escribir un correo. Los dominios `.invalid` son de ejemplo.

```text
Ana Ficticia; contacto ana@example.invalid.
Luis Inventado; contacto luis [arroba] example.invalid.
```

La regla siguiente busca solo correos con una forma concreta. Después sustituye los rangos detectados, desde el final del texto para no desplazar las posiciones que aún faltan:

```python
import re

EMAIL = re.compile(r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b')


def detect(text):
    return [(match.start(), match.end()) for match in EMAIL.finditer(text)]


def redact(text, spans):
    for start, end in sorted(spans, reverse=True):
        text = text[:start] + '[OCULTO]' + text[end:]
    return text
```

El resultado conserva los nombres y el correo escrito con «arroba»:

```text
Ana Ficticia; contacto [OCULTO].
Luis Inventado; contacto luis [arroba] example.invalid.
```

La comparación usa **coincidencia exacta de rangos** con las cuatro marcas de referencia:

| Resultado | Cantidad |
| --- | ---: |
| Verdaderos positivos | 1 |
| Falsos positivos | 0 |
| Falsos negativos | 3 |

En esta muestra, la cobertura o *recall* es `1 / (1 + 3) = 25 %`: se detectó una de las cuatro marcas. Una coincidencia parcial se considera incorrecta bajo esta regla de evaluación, aunque pudiera ocultar parte del texto. Cero falsos positivos en dos frases tampoco significa que la regla no pueda producirlos en otros textos.

Desde la raíz del repositorio de ejemplos:

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/redaction.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -v
```

El programa imprime los textos ficticios; no procesa archivos clínicos ni comprueba copias, metadatos o registros. La función `redact` asume rangos válidos y no solapados proporcionados por este detector. El ejemplo tampoco incluye un modelo de reconocimiento de entidades o **NER**. Añadir uno podría detectar otras menciones, pero también introduciría errores; habría que medir la combinación contra una referencia apropiada y revisar las filtraciones residuales.

## Qué medir antes de confiar en una transformación

Una evaluación útil necesita una referencia revisada, variedad de formatos e idiomas y criterios claros para rangos parciales, entidades solapadas y datos indirectos. Además de contar menciones omitidas, conviene revisar si algún archivo transformado contiene información que no debería circular. El número de archivos con fugas y el número de menciones omitidas responden a preguntas distintas.

También hay que revisar las copias que no pasan por la transformación: entradas originales, logs, colas, cachés, archivos temporales y copias de seguridad. Los falsos negativos tienen consecuencias distintas según quién accede al resultado y para qué; una puntuación global no basta para establecer un umbral seguro.

Como ejercicio, añade una tercera frase inventada que incluya una fecha y un correo con otro formato. Marca sus rangos manualmente antes de ejecutar el detector y calcula cuántos deja sin ocultar. Después identifica qué información adicional necesitarías para evaluar el riesgo de enlace, sin intentar identificar a ninguna persona real.
