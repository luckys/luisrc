---
id: "P144-WINDOW"
title: "Windowing en DICOM: cómo el centro y la anchura cambian una imagen"
published: "2026-11-28T20:00:00Z"
locale: "es"
translationKey: "dicom-windowing-center-width"
slug: "dicom-windowing-centro-anchura"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P144-VOLUME", "P144-PRIVACY"]
description: "Experimenta con el centro y la anchura de una ventana y entiende cómo se transforman valores para mostrarlos en pantalla."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["dicom", "imagenes-medicas", "windowing", "visualizacion"]
---

Dos visores muestran el mismo corte con contrastes diferentes. En uno se distinguen regiones que en el otro parecen casi uniformes. Antes de concluir que los archivos contienen imágenes distintas, conviene revisar cómo se han transformado sus valores para mostrarlos.

El **windowing** permite seleccionar un rango de valores de interés y repartirlo sobre la escala disponible en pantalla. Vamos a explorar la idea con bloques sintéticos y una implementación concreta de DICOM. No utilizaremos imágenes clínicas ni intentaremos establecer ajustes para diagnóstico.

En las entregas anteriores vimos la [geometría de los volúmenes](/posts/imagenes-medicas-cortes-voxeles-espaciado) y los [riesgos de privacidad de los archivos DICOM](/posts/dicom-metadatos-privacidad-imagenes). Aquí nos centramos en una etapa distinta: la presentación de los valores.

## Del valor almacenado al gris mostrado

Una imagen puede contener más valores de intensidad de los que resulta cómodo distinguir a la vez en una pantalla. El windowing selecciona qué parte del rango se representa con más variaciones de gris; los valores que quedan fuera pueden llegar a los extremos de la escala.

```text
valores almacenados
       ↓
transformación de modalidad, cuando corresponda
       ↓
ventana de interés: centro y anchura
       ↓
transformación de presentación y pantalla
```

El flujo real depende del objeto y de sus metadatos. Por ejemplo, una transformación de modalidad puede usar una LUT o `Rescale Slope` y `Rescale Intercept`. La transformación de ventana se aplica a los valores que resultan de esa etapa cuando corresponde. También pueden existir una **VOI LUT**, distintas funciones de ventana o una transformación posterior de presentación. Nuestra demostración implementa únicamente la función **LINEAR** predeterminada sobre números ya preparados.

## Centro y anchura

El **Window Center** indica dónde se sitúa la región de interés. Moverlo desplaza el intervalo al que dedicamos los grises disponibles.

La **Window Width** controla la amplitud del intervalo. Al estrecharlo, las diferencias dentro de esa zona ocupan una parte mayor de la escala de salida, mientras que más valores de fuera llegan a los extremos. Al ensancharlo, se representa un rango mayor, generalmente con menos diferencia visual por unidad de entrada.

En una ventana sencilla con centro `100` y anchura `201`, la función LINEAR de DICOM sitúa sus límites en `-0,5` y `199,5`. Con salida normalizada entre `0` y `1`, el valor `99,5` se transforma en `0,5`. El resultado exacto en una pantalla dependerá de las etapas posteriores y de cómo se cuantice a niveles de gris.

## Prueba los controles

Mueve los deslizadores con el ratón o el teclado. Los cinco bloques contienen siempre los mismos valores sintéticos: `20`, `60`, `100`, `140` y `180`. Cambia la ventana y observa la escala resultante y la curva. Las cifras de salida son niveles de gris redondeados entre `0` y `255`.

<iframe src="/assets/interactive/medical-windowing/index.html" title="Demostración interactiva de centro y anchura de ventana" loading="lazy" style="width:100%;height:850px;border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abrir la demostración en una pestaña](/assets/interactive/medical-windowing/index.html).

Por ejemplo, deja el centro en `100` y reduce la anchura de `201` a `41`. Los valores alejados del centro llegan a negro o blanco en esta representación; el valor cercano al centro sigue teniendo un gris intermedio. A continuación, mueve el centro: la parte inclinada de la curva se desplaza. Los números originales no cambian; lo que cambia es la forma de mostrarlos.

El simulador asigna `0` a negro y `255` a blanco para que sea fácil seguirlo. En un visor DICOM, la relación entre extremos y colores puede depender de `Photometric Interpretation` y de la presentación; no debemos asumir que el mínimo siempre se mostrará negro.

## La fórmula LINEAR de DICOM

La [especificación de VOI LUT](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.11.2.html) define la función LINEAR predeterminada con un desplazamiento de `0,5` y una anchura efectiva de `w - 1`. Para salida entre `0` y `1`, nuestra implementación es:

```javascript
function linearWindow(x, center, width) {
  if (![x, center, width].every(Number.isFinite) || width < 1) {
    throw new RangeError('finite inputs and width >= 1 required');
  }
  const low = center - 0.5 - (width - 1) / 2;
  const high = center - 0.5 + (width - 1) / 2;
  if (x <= low) return 0;
  if (x > high) return 1;
  return (x - (center - 0.5)) / (width - 1) + 0.5;
}
```

Cuando `width` es `1`, los dos límites coinciden. Las dos primeras condiciones devuelven un extremo u otro para cualquier entrada finita y no se llega a dividir entre cero: la función actúa como un umbral. Para otros valores de anchura, las entradas intermedias siguen la recta definida por el estándar.

Esta fórmula no debe confundirse con **LINEAR_EXACT** ni con `SIGMOID`, que tienen definiciones diferentes. Tampoco reemplaza el tratamiento de una VOI LUT, las transformaciones de modalidad o presentación ni las reglas de un visor completo.

## Verificar el ejemplo

El [código del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/medical-windowing) incluye la función, la página interactiva y pruebas para los límites, el punto medio, el umbral de anchura `1` y las entradas inválidas:

```bash
node --test packages/medical-windowing/windowing.test.mjs
```

La demostración usa datos generados en el navegador y no envía información a un servidor. Es una ayuda para entender la transformación, no un lector DICOM ni una implementación para uso clínico. En una aplicación real habría que interpretar el objeto completo, contrastar los resultados con implementaciones de referencia y validar las condiciones de uso correspondientes.

## Para seguir aprendiendo

- [DICOM: VOI LUT Module](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.11.2.html), con las definiciones de LINEAR, LINEAR_EXACT y SIGMOID.
- [DICOM: Modality LUT Module](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.11.html), sobre transformaciones previas a la presentación.
- [Código del ejemplo y pruebas](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/medical-windowing).
