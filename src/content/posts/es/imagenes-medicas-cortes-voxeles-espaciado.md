---
id: "P144-VOLUME"
title: "Imágenes médicas en 3D: cortes, vóxeles y espaciado"
published: "2026-11-28T18:00:00Z"
locale: "es"
translationKey: "medical-imaging-slices-voxels-spacing"
slug: "imagenes-medicas-cortes-voxeles-espaciado"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P124", "P135"]
description: "Construye y visualiza un volumen sintético para entender la geometría de cortes, vóxeles y remuestreo sin utilizar imágenes clínicas."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["imagenes-medicas", "dicom", "volumenes", "vision-artificial"]
---

Una aplicación recibe doce cortes de una imagen y los apila como si la distancia entre ellos fuera la misma que entre los píxeles de cada corte. La figura resultante parece coherente, pero queda comprimida en una dirección. El problema no está necesariamente en los valores de los píxeles: falta interpretar su tamaño y su posición en el espacio.

Para entenderlo vamos a construir un volumen con una figura geométrica sintética, sin pacientes ni datos clínicos. Después cambiaremos la separación de su rejilla y veremos qué información aporta el **espaciado**. El ejemplo sirve para aprender geometría, no para diagnóstico ni para procesar estudios reales.

## De una imagen 2D a un volumen 3D

Un **corte** o *slice* puede representarse como una matriz bidimensional. Al reunir cortes que pertenecen a un mismo volumen, obtenemos una matriz tridimensional. Cada elemento es un **vóxel**, el equivalente tridimensional de un píxel.

```text
                    eje z: entre cortes
                       ↑
       corte 2     ┌───────────┐
                   │  píxeles  │
       corte 1   ┌─┴─────────┐ │
                 │           │─┘
       corte 0 ┌─┴─────────┐ │
               │  y × x    │─┘
               └───────────┘
```

En el código usaremos el orden de índices `[z, y, x]`: primero el corte, después la fila y finalmente la columna. Es una convención del ejemplo, no una regla universal para todas las bibliotecas. Antes de combinar herramientas conviene comprobar el orden de sus ejes y cómo representan la orientación.

Un vóxel tiene un valor y una posición en una rejilla. Sus valores pueden representar distintas magnitudes según la modalidad, el procesamiento y los metadatos. No debemos interpretar un valor aislado como si siempre tuviera el mismo significado físico o clínico.

## Por qué importa el espaciado

El **spacing** indica la distancia física entre centros de muestras vecinas en cada dirección. En el ejemplo, expresado como `[z, y, x]`, utilizaremos `[3, 1, 1]` milímetros. Eso significa que dos cortes consecutivos están separados 3 mm, mientras que en el plano de cada corte los centros de píxeles vecinos están separados 1 mm.

| Dirección | Separación entre centros | Número de muestras |
| --- | ---: | ---: |
| z | 3 mm | 12 cortes |
| y | 1 mm | 40 filas |
| x | 1 mm | 48 columnas |

Si tratamos las tres separaciones como si fueran de 1 mm, la dimensión z aparecerá tres veces más corta en la escala representada. La matriz contiene `12 × 40 × 48` valores, pero sus dimensiones numéricas no bastan para deducir la geometría física.

En una rejilla regular, la distancia entre el centro de la primera muestra y el de la última de un eje es:

```text
extensión entre centros = (número de muestras - 1) × separación
```

Para los 12 cortes del ejemplo es `(12 - 1) × 3 = 33 mm`. Esta definición mide **de centro a centro**. No es necesariamente el tamaño total del soporte físico de todos los vóxeles ni el grosor de tejido adquirido.

## Qué aporta DICOM a la geometría

**DICOM** es un estándar que define, entre otras cosas, objetos, atributos y comunicación para información de imágenes médicas. Un archivo puede contener datos de imagen y metadatos; el contenido exacto depende del tipo de objeto. Una representación frecuente organiza la información en paciente, estudio, serie e instancia, pero no todas las instancias son imágenes ni todas las imágenes se guardan como un corte por archivo.

Cuando se dispone de los atributos adecuados, la posición y orientación de una imagen ayudan a situarla en un sistema de coordenadas del paciente. [Image Position (Patient), Image Orientation (Patient) y Pixel Spacing](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.7.6.2.html) describen aspectos distintos de esa geometría. `Pixel Spacing` se expresa en orden **fila, columna**, que no equivale automáticamente al orden `[z, y, x]` de nuestro array.

Tampoco conviene ordenar los cortes por nombre de archivo o asumir que el número de instancia representa siempre una posición espacial fiable. Hay que examinar orientación y posición, comprobar que las imágenes se pueden agrupar y detectar huecos o separaciones irregulares. En una serie con planos paralelos, puede calcularse la posición de cada corte proyectando su posición sobre la normal del plano y ordenar por esa coordenada; si los planos no son compatibles, hace falta tratarlos de otra manera.

### Un ejemplo numérico de ordenación espacial

Supongamos tres planos ficticios paralelos con dos direcciones del plano `fila = (0, 1, 0)` y `columna = (0, 0, 1)`. Su producto vectorial da una dirección normal `(1, 0, 0)`. Si proyectamos cada posición sobre esa normal con un producto escalar, obtenemos una coordenada a lo largo del eje perpendicular a los planos:

```text
normal = fila × columna = (1, 0, 0)
proyección = posición · normal
```

| Plano ficticio | Posición `(x, y, z)` en mm | Proyección en mm |
| --- | --- | ---: |
| 3 | `(6, 0, 12)` | 6 |
| 1 | `(0, 0, 12)` | 0 |
| 2 | `(3, 0, 12)` | 3 |

Ordenar por la proyección produce `1 → 2 → 3`, con separaciones de `3` y `3` mm. Ordenar por la tercera coordenada no aporta información aquí: en los tres casos `z = 12`. El sentido creciente depende de la normal elegida; no debe interpretarse automáticamente como una dirección anatómica concreta.

El ejercicio [slice_order.py](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/medical-imaging-synthetic/slice_order.py) recibe una orientación compartida y posiciones ficticias, comprueba que las dos direcciones sean aproximadamente unitarias y ortogonales, calcula la normal y ordena las proyecciones. También señala separaciones irregulares o posiciones prácticamente repetidas. Con menos de dos separaciones devuelve `insufficient_gaps`: una sola distancia no basta para comprobar regularidad.

```bash
PYTHONPATH=packages/medical-imaging-synthetic python3 packages/medical-imaging-synthetic/slice_order.py
PYTHONPATH=packages/medical-imaging-synthetic python3 -m unittest discover -s packages/medical-imaging-synthetic -p 'test_slice_order.py' -v
```

La tolerancia numérica del ejemplo es una elección didáctica, no un criterio clínico. El código **no lee DICOM**: presupone que todos los planos comparten orientación y sistema de referencia y no comprueba desplazamientos laterales, adquisición, imágenes multiframe ni compatibilidad entre instancias. Un estado `regular` solo significa que las separaciones proyectadas calculadas coinciden dentro de esa tolerancia; no certifica que sea seguro construir un volumen. La [definición DICOM del plano de imagen](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.7.6.2.html) describe los atributos y exige que los vectores de dirección sean ortogonales y unitarios.

El **grosor nominal del corte** (*Slice Thickness*) y la distancia entre centros de cortes son conceptos diferentes. Pueden coincidir, pero no debemos sustituir uno por otro sin comprobarlo. El laboratorio de este artículo ya parte de una rejilla regular conocida: no lee DICOM ni resuelve estos casos.

## Remuestrear no crea detalle adquirido

El **resampling** calcula valores sobre una rejilla nueva. Si pasamos de una separación de 3 mm en z a otra de 1 mm, aparecerán muestras intermedias. Con interpolación lineal, esas muestras se calculan a partir de valores vecinos: facilitan ciertas operaciones geométricas, pero no recuperan información que el estudio original no capturó.

Para mantener la extensión entre centros en nuestro ejemplo, necesitamos 34 muestras en z:

```text
(12 - 1) × 3 mm = (34 - 1) × 1 mm = 33 mm
```

La elección de interpolación depende del dato. La interpolación lineal puede ser útil para intensidades continuas; para una máscara de clases, normalmente se utiliza vecino más cercano para no crear etiquetas intermedias. Cualquier transformación puede alterar bordes o detalles y debe evaluarse para la tarea concreta.

Cuando el nuevo espaciado solicitado no divide exactamente la extensión, redondear el tamaño de salida obliga a elegir qué conservar. Nuestro ejemplo conserva la distancia entre centros extremos y registra el **espaciado efectivo**, que puede diferir ligeramente del solicitado. Otras bibliotecas utilizan convenciones de rejilla y bordes diferentes: comprueba su documentación antes de comparar resultados.

<iframe src="/assets/visuals/spacing-demo/spacing-demo.html" title="Comparar espaciado solicitado y rejilla efectiva" loading="lazy" width="100%" height="850" style="border:0;border-radius:12px"></iframe>

[Abre el visor de espaciado](/assets/visuals/spacing-demo/spacing-demo.html) para comparar las posiciones de los centros. Por ejemplo, al solicitar 2 mm, el laboratorio redondea 16,5 intervalos a 16 mediante la regla de empate al entero par de Python: obtiene 17 muestras y un espaciado efectivo de 2,0625 mm. El visor ilustra la geometría del eje z; no interpola imágenes ni lee DICOM.

## Laboratorio: un elipsoide sintético

El [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/medical-imaging-synthetic) crea un array con valores `20` y `180` que forman un elipsoide. No contiene anatomía, no procede de un estudio y no es un archivo DICOM. Esta parte prepara la intuición espacial; en la siguiente entrega trataremos los metadatos y la privacidad de DICOM.

```python
shape = (12, 40, 48)      # z, y, x
spacing = (3.0, 1.0, 1.0) # milímetros, en el mismo orden
z, y, x = np.indices(shape)
ellipsoid = (
    ((z - 5.5) / 4.5) ** 2
    + ((y - 19.5) / 14) ** 2
    + ((x - 23.5) / 17) ** 2
) <= 1
volume = np.where(ellipsoid, 180, 20).astype(np.float32)
```

Después remuestreamos linealmente hasta obtener una separación efectiva de `1 mm` en los tres ejes y mostramos tres planos ortogonales. La escala de colores es la misma en los tres gráficos.

![Tres planos ortogonales del elipsoide sintético tras el remuestreo](/assets/medical-imaging/orthogonal-planes.png)

El resultado tiene forma `[34, 40, 48]` y conserva los `33 mm` entre centros extremos en z. Las pruebas también verifican que aparecen valores intermedios por la interpolación y que se rechazan separaciones inválidas. La figura ilustra la geometría del array; no representa un estudio médico real.

Para reproducirlo con la imagen de contenedor utilizada en el laboratorio, desde el repositorio de ejemplos:

```bash
docker run --rm --network none --user "$(id -u):$(id -g)" \
  -e MPLCONFIGDIR=/tmp/matplotlib \
  -v "$PWD/packages/medical-imaging-synthetic:/work" -w /work \
  --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  volume.py
```

Con la misma invocación, sustituyendo `volume.py` por `-m unittest -v test_volume.py`, se ejecutan las pruebas. Se necesita tener disponible esa imagen de contenedor; `--network none` desactiva el acceso a la red durante la ejecución.

## Para seguir aprendiendo

- [DICOM: módulo del plano de imagen](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.7.6.2.html), para consultar posición, orientación, espaciado y grosor.
- [SciPy: `ndimage.zoom`](https://docs.scipy.org/doc/scipy/reference/generated/scipy.ndimage.zoom.html), sobre interpolación y convenciones de rejilla.
- [Código, figura y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/medical-imaging-synthetic).
