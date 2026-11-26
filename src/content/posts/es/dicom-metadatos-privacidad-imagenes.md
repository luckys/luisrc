---
id: "P144-PRIVACY"
title: "DICOM y privacidad: por qué eliminar el nombre no basta"
published: "2026-11-28T19:00:00Z"
locale: "es"
translationKey: "dicom-metadata-privacy"
slug: "dicom-metadatos-privacidad-imagenes"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P144-VOLUME"]
description: "Conoce la jerarquía DICOM y los riesgos de compartir metadatos o píxeles mediante un ejemplo sintético y comprobable."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["dicom", "imagenes-medicas", "privacidad", "datos-sinteticos"]
---

Un equipo quiere compartir una imagen para probar una aplicación. Abre el archivo DICOM, elimina el nombre del paciente y guarda una copia. ¿Ya se puede distribuir? Todavía no: puede haber identificadores en otros atributos, fechas que permitan relacionar el estudio con información externa o texto incluido en los propios píxeles.

En la [entrega anterior](/posts/imagenes-medicas-cortes-voxeles-espaciado) trabajamos con la geometría de un volumen sintético. Ahora veremos cómo se organiza la información de un estudio y por qué la privacidad exige revisar más que un campo. El laboratorio genera archivos ficticios y elimina tres atributos para demostrar lo que queda; **no es una herramienta de anonimización ni debe utilizarse con datos reales**.

## Paciente, estudio, serie e instancia

Una forma habitual de organizar los objetos DICOM es esta:

```text
Paciente
  └── Estudio: una exploración o procedimiento
        ├── Serie A: grupo relacionado de objetos
        │     ├── Instancia 1
        │     └── Instancia 2
        └── Serie B: otro grupo relacionado
              └── Instancia 3
```

Una **instancia** es un objeto DICOM concreto, identificado mediante un **SOP Instance UID**. Puede representar una imagen, pero existen también otros tipos de objetos, como informes estructurados. Además, una imagen puede contener varios *frames*: no hay que asumir que un archivo equivale siempre a un corte ni que todas las instancias de una serie forman un volumen regular.

Los identificadores `StudyInstanceUID`, `SeriesInstanceUID` y `SOPInstanceUID` ayudan a distinguir y relacionar objetos. Un UID no tiene que contener un nombre para resultar sensible: si otra parte conserva una copia con el mismo UID, podría usarlo para enlazar información. Al modificar identificadores en un proceso real, las referencias entre objetos también deben permanecer coherentes; cambiar valores al azar sin actualizar sus referencias puede romper el estudio.

## Qué hay dentro de un dataset DICOM

Un **dataset** contiene atributos identificados por una pareja de números, llamada **tag**, y asociados a una representación de valor o **VR**. La VR indica cómo se codifica y se interpreta el valor. Por ejemplo, `PatientName` tiene el tag `(0010,0010)` y `PatientID`, `(0010,0020)`. Atributos como `Rows` y `Columns` describen la matriz de la imagen; `PixelData` puede contener sus muestras.

También hay secuencias con datasets anidados y atributos privados, cuyo significado puede depender del fabricante. Algunos campos son texto libre y pueden incluir información inesperada. Por eso revisar únicamente unos pocos nombres conocidos deja fuera otras posibles rutas de identificación.

| Información | Ejemplo de riesgo |
| --- | --- |
| Identificadores directos | Nombre, identificador o fecha de nacimiento. |
| Fechas y horas | Relacionar el estudio con otros registros disponibles. |
| UIDs y referencias | Vincular copias del mismo estudio o sus objetos derivados. |
| Atributos privados y texto libre | Datos no previstos por una lista corta de campos. |
| Píxeles y overlays | Texto superpuesto o características visuales reconocibles. |

El riesgo depende del contexto, los destinatarios y la información auxiliar disponible. El propio [estándar DICOM](https://dicom.nema.org/medical/dicom/current/output/chtml/part15/chapter_E.html) advierte de que aplicar perfiles de confidencialidad a los atributos no garantiza por sí solo que el objeto completo quede desidentificado.

## Un experimento con datos ficticios

El [laboratorio de ejemplo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/dicom-synthetic) genera una imagen DICOM muy pequeña de `4 × 4` píxeles, con valores geométricos y un nombre inventado. El archivo representa un ejemplo sintético de **Secondary Capture**, no una imagen clínica ni una prueba de conformidad para todos los visores.

La función elimina solamente tres atributos de una copia:

```javascript
export function removeSelectedFields(source) {
  const copy = structuredClone(source);
  delete copy.PatientName;
  delete copy.PatientID;
  delete copy.PatientBirthDate;
  return copy;
}
```

Tras guardar la copia y volver a leerla, las pruebas comprueban que esos atributos ya no están, que el original sigue intacto y que los 16 bytes de píxeles no han cambiado. La copia conserva a propósito la fecha y hora del estudio, los UIDs y `BurnedInAnnotation` con valor `YES`. Este último valor es una señal sintética para el ejercicio: los píxeles generados son una figura geométrica y **no contienen texto identificable**.

El resultado ilustra el problema: quitar unos tags concretos no protege el resto de la información. El código tampoco inspecciona secuencias, elimina atributos privados, modifica UIDs ni limpia imágenes. Ninguno de los dos archivos generados debe etiquetarse como desidentificado.

Para reproducirlo desde el repositorio de ejemplos:

```bash
pnpm install --filter @luisrc-examples/dicom-synthetic --frozen-lockfile
pnpm --filter @luisrc-examples/dicom-synthetic test
node packages/dicom-synthetic/lab.mjs
```

El comando crea las dos muestras y un informe en `packages/dicom-synthetic/results/`. Los UID sintéticos se generan de nuevo en cada ejecución, así que los archivos binarios cambiarán; las propiedades comprobadas por las pruebas deben mantenerse. La prueba de lectura y escritura utiliza la misma biblioteca en ambos sentidos, de modo que no demuestra interoperabilidad con todos los sistemas DICOM.

## Píxeles, overlays y datos derivados

Los metadatos y los píxeles son superficies distintas. Un nombre puede estar dibujado sobre una imagen o aparecer como información gráfica adicional. En algunos casos, las características visuales de la propia imagen o una reconstrucción pueden contribuir a reconocer a una persona. Quitar `PatientName` no modifica ninguna de esas superficies.

La opción **Clean Pixel Data** del estándar aborda información identificativa incorporada a píxeles y puede requerir intervención humana. La marca `BurnedInAnnotation` aporta información sobre anotaciones, pero no sustituye una revisión adecuada del contenido ni demuestra por sí sola que no exista ningún riesgo. Los objetos derivados, capturas, miniaturas y registros también deben entrar en el alcance de la evaluación.

## Cómo abordar un proceso real

Antes de compartir datos reales hay que definir el propósito, el destinatario, el entorno y la información que debe conservarse. DICOM especifica un **Basic Application Level Confidentiality Profile** y opciones adicionales con acciones para diferentes atributos y tipos de contenido. Su aplicación requiere herramientas apropiadas, políticas adaptadas al contexto y comprobaciones del resultado; no basta con ejecutar la pequeña función del laboratorio.

Un proceso de producción también debe contemplar atributos anidados y privados, consistencia de referencias, píxeles y gráficos, controles de acceso y riesgo residual de reidentificación. El tratamiento de fechas y UID puede afectar a la utilidad de los datos y a la relación entre objetos, por lo que debe diseñarse y revisarse para el caso concreto con los responsables correspondientes.

Para desarrollar una funcionalidad que no necesita datos reales, generar ejemplos sintéticos como estos evita introducir información de pacientes en el repositorio. Aun así, un archivo sintético debe describirse como tal y no debe usarse para afirmar que un procedimiento funciona sobre todas las modalidades o archivos reales.

## Para seguir aprendiendo

- [DICOM PS3.15: perfiles de confidencialidad](https://dicom.nema.org/medical/dicom/current/output/chtml/part15/chapter_E.html), incluidos sus límites y opciones.
- [DICOM PS3.3: modelo de información](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/chapter_A.html), para consultar los tipos de objetos.
- [dcmjs](https://github.com/dcmjs-org/dcmjs), la biblioteca usada para escribir y leer las muestras.
- [Código y pruebas del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/dicom-synthetic).
