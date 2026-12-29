---
id: "P132"
title: "OCR clínico y PDF escaneados: por qué un rectángulo negro no elimina el texto"
published: "2026-11-26T17:00:00Z"
locale: "es"
translationKey: "clinical-ocr-scanned-pdf-redaction-layers"
slug: "ocr-clinico-escaneados-ocultacion-capas"
draft: true
status: "draft"
level: "avanzado"
prerequisites: ["P125-REDACTION", "P129"]
description: "Procesa un PDF ficticio con OCR y compara una superposición visual con la modificación de píxeles y la reconstrucción del archivo."
author: "Luis Ramírez Calle"
series: "Información clínica e interoperabilidad"
tags: ["healthcare", "ocr", "pdf", "privacy"]
---

Una persona tapa un nombre con un rectángulo negro en un PDF y comparte el archivo. Al seleccionar o extraer el texto, el nombre sigue apareciendo: el rectángulo solo cubría la página visualmente y el texto original seguía en otra capa.

Con documentos clínicos escaneados hay que considerar tanto lo que se ve como lo que el archivo conserva y lo que un OCR puede reconstruir. Este laboratorio utiliza un documento inventado y compara dos transformaciones. No es una herramienta para ocultar datos de pacientes reales.

## PDF digital, imagen y capa OCR

Un PDF puede contener texto digital seleccionable, imágenes, vectores, anotaciones y otros objetos. Una página escaneada puede ser solo una imagen; otro PDF puede superponer una capa de texto reconocida mediante OCR para permitir búsquedas.

```text
PDF digital ──► rasterizar ──► imagen ──► OCR ──► texto + posiciones
     │                             │
     ├── capa de texto             └── píxeles visibles
     └── otros objetos y metadatos
```

Extraer texto con `pdftotext` y obtener una cadena vacía no demuestra que una página no contenga información: la imagen puede seguir siendo perfectamente legible. El OCR analiza esa imagen y propone texto y, según el formato de salida, posiciones y puntuaciones. La [documentación de Tesseract](https://tesseract-ocr.github.io/tessdoc/Command-Line-Usage.html) muestra salidas como texto y TSV con coordenadas.

Las puntuaciones de confianza no garantizan que un valor sea correcto. Un decimal, una unidad o una negación mal reconocidos pueden cambiar el significado. El artículo sobre [OCR y tasa de error](/posts/ocr-documentos-escaneados-confidence-cer) profundiza en cómo medir errores contra una referencia.

## Orden de lectura, tablas y rotación

Una página con dos columnas no necesariamente debe leerse de izquierda a derecha por filas. Un informe con una tabla puede asociar cada resultado a su unidad y a su etiqueta mediante posiciones, no solo por cercanía en el texto extraído. Al convertir la página en una cadena lineal podemos perder esas relaciones.

La rotación y la inclinación también afectan al OCR y a la ubicación de los fragmentos. Si giramos o redimensionamos una imagen, debemos transformar las coordenadas de sus regiones antes de usar cajas anteriores. Una caja correcta sobre la imagen original puede apuntar a otro lugar después del giro.

Para evaluar un pipeline, conserva la versión de la imagen, el tamaño, la orientación, la página y las coordenadas asociadas a cada fragmento. La revisión debe poder volver a la fuente: una salida estructurada sin la página o región de origen es más difícil de comprobar.

## Laboratorio: dos formas de tapar un nombre ficticio

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/clinical-records) crea un PDF digital con dos líneas inventadas: `PACIENTE FICTICIO: ANA FICTICIA` y `RESULTADO: 5.4 mg/dL`. No interpreta el resultado ni afirma que sea clínicamente significativo.

Después crea dos recorridos:

```text
PDF digital ──► dibujar rectángulo negro ──► pdftotext recupera el nombre
      │
      └──► rasterizar ──► modificar píxeles ──► crear PDF nuevo solo imagen
                                  │                         │
                                  └── OCR de comprobación  └── pdftotext
```

En el primer recorrido el nombre permanece en la capa de texto. En el segundo, el script modifica una región conocida de la imagen y construye un PDF nuevo a partir de esa imagen. No copia al PDF nuevo la capa de texto del documento digital original.

La modificación de píxeles de este fixture se realiza con Pillow:

```python
import sys
from PIL import Image, ImageDraw


if __name__ == '__main__':
    with Image.open(sys.argv[1]) as source:
        image = source.convert('RGB')
        if image.size != (1224, 1584):
            raise ValueError('unexpected fixture size')
        ImageDraw.Draw(image).rectangle((75, 140, 900, 205), fill='black')
        image.save(sys.argv[2])
```

Las coordenadas están fijadas para **esta única imagen** de 1224 × 1584 píxeles a 144 DPI. No detectan nombres ni se adaptan a otras páginas, giros o resoluciones. Aplicarlas a un documento diferente podría tapar el lugar equivocado o dejar texto visible.

## De coordenadas PDF a píxeles: un caso controlado

En el PDF de este laboratorio la página mide 612 × 792 unidades, parte de `(0, 0)`, no está girada y la región visible coincide con la página completa. Para este caso, el rectángulo visual se dibuja en `(x=37, y=690)` con ancho `413` y alto `32`. La imagen resultante usa el origen arriba a la izquierda; el eje vertical aumenta hacia abajo.

```text
PDF, origen abajo a la izquierda     Imagen, origen arriba a la izquierda
           y ▲                      (0,0) ─────────────► x
             │                          │ [rectángulo]
   rectángulo│                          ▼ y
       (0,0) └──────► x
```

Con unidades PDF predeterminadas de `1/72` de pulgada, la escala es `dpi / 72`. Para una caja `(x, y, ancho, alto)` en una página de altura `H`, las coordenadas continuas de imagen son:

```text
izquierda = x × escala                derecha = (x + ancho) × escala
arriba    = (H - y - alto) × escala   abajo   = (H - y) × escala
```

El ejercicio [pdf_coordinates.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/pdf_coordinates.py) redondea los extremos exteriores hacia fuera y devuelve una caja semiabierta `[izquierda, derecha) × [arriba, abajo)`:

| Resolución | Caja en píxeles del rectángulo PDF |
| --- | --- |
| 72 DPI | `(37, 70, 450, 102)` |
| 144 DPI | `(74, 140, 900, 204)` |
| 288 DPI | `(148, 280, 1800, 408)` |

```bash
PYTHONPATH=packages/clinical-records python3 packages/clinical-records/pdf_coordinates.py
PYTHONPATH=packages/clinical-records python3 -m unittest discover -s packages/clinical-records/tests -p 'test_pdf_coordinates.py' -v
```

Esta tabla transforma el **rectángulo visual del PDF**, no calcula la máscara del experimento OCR. La máscara de Pillow mostrada antes es otra caja fija y sus extremos son inclusivos, mientras que aquí usamos intervalos semiabiertos. Por ejemplo, el extremo derecho `900` de esta tabla excluye el píxel 900; en `ImageDraw.rectangle`, el extremo dado se incluye. La [documentación de Pillow](https://pillow.readthedocs.io/en/stable/reference/ImageDraw.html) detalla sus coordenadas.

La fórmula no sirve sin ajustes para páginas rotadas, recortadas, con origen desplazado, `UserUnit` distinto o transformaciones adicionales. La [referencia PDF](https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf) distingue el espacio de usuario del espacio de dispositivo y permite que la región visible dependa del `CropBox`. El ejercicio no detecta esas condiciones, no abre PDFs ni verifica que la caja cubra información sensible; no debe utilizarse para ocultar documentos reales.

## Qué observamos en esta ejecución

El experimento usa `pdf-lib`, `pdftoppm` y `pdftotext`, Pillow y Tesseract.js con un modelo español local. Crea los archivos en un directorio temporal y los elimina al finalizar. La [captura de resultados](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/clinical-records/fixtures/ocr-redaction-run.v1.json) contiene solo valores booleanos.

| Comprobación sobre el fixture | Resultado |
| --- | --- |
| `pdftotext` recupera el nombre bajo la superposición negra | Sí |
| El PDF escaneado original tiene texto extraíble con `pdftotext` | No |
| El OCR reconoce el marcador en la imagen original | Sí |
| El OCR reconoce el marcador completo en la imagen modificada | No |
| El PDF reconstruido tiene texto extraíble con `pdftotext` | No |
| El OCR reconoce `5.4` en la imagen modificada | Sí |

Este resultado demuestra esas observaciones para el documento generado. Que un OCR no reconozca una cadena completa **no prueba** que ningún fragmento sea recuperable, y `pdftotext` no inspecciona todas las formas posibles de contenido oculto. En un archivo real también podrían quedar metadatos, adjuntos, anotaciones, capas, miniaturas o copias anteriores. La [documentación de Adobe sobre saneamiento](https://helpx.adobe.com/uk/acrobat/desktop/protect-documents/redact-pdfs/sanitize.html) describe categorías de contenido oculto que pueden requerir revisión.

## Reproducir la prueba

El ejemplo reutiliza `pdf-lib` 1.17.1 y Tesseract.js 7.0.0 del paquete `document-ingestion`, su modelo español ya preparado, Poppler y Python con Pillow. Las dependencias JavaScript se preparan con **pnpm** siguiendo el README de ese paquete. En la ejecución registrada se usaron Node 26.13.1, Poppler 24.08.0 y Pillow 10.2.0.

Desde la raíz del repositorio de ejemplos:

```bash
node --test packages/clinical-records/tests/ocr-redaction.test.mjs
node packages/clinical-records/ocr-redaction.mjs
```

La prueba comprueba los seis resultados de la tabla. El OCR depende del motor, el modelo y el entorno; un resultado distinto debe investigarse, no corregirse ocultando el fallo. El programa no acepta documentos arbitrarios ni está preparado para despliegue.

## Antes de procesar documentos reales

Una solución real necesita identificar todas las áreas y objetos sensibles, aplicar una transformación adecuada al tipo de archivo y verificar el resultado con más de una técnica. También debe revisar el acceso a originales, temporales, registros y copias, así como los efectos de la transformación sobre el contenido clínico útil.

Como ejercicio, cambia la resolución de rasterización en una copia del laboratorio sin cambiar el rectángulo. Predice por qué las coordenadas dejan de corresponder a la misma zona y observa que la comprobación del tamaño de imagen detiene el ejemplo. Compara después la posición predicha por la tabla con la imagen generada y diseña cómo registrarías la transformación geométrica para una página girada.
