---
id: "P145-GRADCAM"
title: "Grad-CAM: qué muestra un mapa de activación y qué no demuestra"
published: "2026-11-28T23:00:00Z"
locale: "es"
translationKey: "gradcam-visual-explanations-limits"
slug: "gradcam-mapas-activacion-limites"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P138", "P145-CALIBRATION"]
description: "Construye un mapa Grad-CAM sobre una red sintética y aprende a interpretar sus límites y sus comprobaciones."
author: "Luis Ramírez Calle"
series: "Visión artificial: imágenes, modelos y documentos"
tags: ["vision-artificial", "grad-cam", "explicabilidad", "evaluacion"]
---

Una red marca una zona de una imagen y un mapa coloreado parece iluminar justo el objeto que esperábamos. Es tentador pensar que ya sabemos por qué ha acertado. Pero una imagen convincente no basta para demostrar que el modelo haya aprendido la relación correcta o que funcione en otros casos.

**Grad-CAM** utiliza activaciones y gradientes de una red para construir un mapa asociado a una salida y a una capa elegidas. Vamos a generar uno con la red de segmentación sintética de los artículos anteriores y a compararlo con el de una red inicializada al azar. El ejemplo no contiene imágenes clínicas ni constituye una herramienta de diagnóstico.

## De una salida a un mapa espacial

En clasificación podemos elegir una puntuación de clase, como el *logit* de «gato». Grad-CAM calcula cómo cambia esa salida con respecto a las activaciones de una capa convolucional. A grandes rasgos:

```text
imagen → red → puntuación elegida
           │          │
           │      gradientes respecto a la capa
           └→ activaciones + pesos medios de gradiente
                         ↓
               suma por canales → ReLU → mapa
```

El método original promedia espacialmente los gradientes de cada canal para obtener su peso, combina los mapas de activación usando esos pesos y aplica **ReLU** al resultado. Esa última operación conserva la parte positiva de la combinación y descarta la negativa. Después se puede ampliar el mapa para superponerlo a la imagen.

El resultado depende de la entrada, la salida objetivo, la capa y la implementación. El mapa suele tener una resolución espacial menor que la imagen original: ampliarlo mediante interpolación facilita verlo, pero no recupera detalle que la capa no tiene. El [artículo original de Grad-CAM](https://openaccess.thecvf.com/content_iccv_2017/html/Selvaraju_Grad-CAM_Visual_Explanations_ICCV_2017_paper.html) describe el procedimiento y sus aplicaciones.

## Qué salida elegimos en segmentación

La red del laboratorio devuelve un *logit* por píxel para la clase positiva. Para obtener una única salida escalar elegimos una **región de interés** (**ROI**) y calculamos la media de los logits positivos dentro de ella. Explicamos esa magnitud concreta, no toda la máscara ni la decisión completa del sistema.

En este ejemplo la ROI son los 18 píxeles positivos de la máscara de referencia de una imagen sintética de test. Utilizamos esa anotación para definir una pregunta controlada: «¿Qué mapa produce el método para la puntuación media de esta región?». En un sistema desplegado puede no haber una máscara de referencia disponible. Seleccionar una ROI a partir de la referencia aquí no demuestra que la técnica pueda localizar el defecto por sí sola.

La capa elegida es la última ReLU del segundo bloque del encoder. Sus mapas tienen resolución `16 × 16`; la imagen de entrada tiene `32 × 32`. Aplicamos interpolación bilineal para dibujar el resultado sobre la imagen.

## Un ejemplo con dos redes

La figura muestra la misma imagen sintética, la ROI, el mapa de la red entrenada y el mapa de una red con pesos aleatorios. Ambas usan la misma arquitectura, entrada, región objetivo y capa. Cada mapa se normaliza por separado entre su mínimo y su máximo para hacerlo visible.

![Imagen sintética con un rectángulo brillante, región objetivo y mapas Grad-CAM de una red entrenada y otra aleatoria](/assets/visuals/vision-gradcam/gradcam.png)

En esta ejecución, el mapa de la red entrenada se concentra visualmente cerca del rectángulo. El de la red aleatoria muestra una distribución distinta, con más intensidad en otras zonas. La puntuación media de los logits en la ROI fue aproximadamente `7,505` para la red entrenada y `0,022` para la aleatoria. Son **logits**, no probabilidades.

Los rangos máximos de los mapas antes de la ampliación y la normalización también son distintos: alrededor de `0,02634` y `0,0000486`, respectivamente. Como cada imagen se normaliza por separado, dos colores igualmente intensos **no representan necesariamente la misma magnitud numérica**. Una red aleatoria también puede producir una figura con estructura: el color por sí solo no demuestra que la red haya aprendido nada útil.

Esta es una comparación visual de una imagen y una inicialización aleatoria. No es una evaluación completa de fidelidad ni una prueba de que el método siempre cambie de la misma manera al alterar los pesos.

## La operación principal en código

En el [laboratorio completo](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-gradcam), `activation` contiene los mapas de la capa seleccionada y `gradient` contiene las derivadas de la salida escalar respecto a esos mapas. Ambos usan el orden `[imagen, canal, alto, ancho]`:

```python
weights = gradient.mean(dim=(2, 3), keepdim=True)
weighted = (weights * activation).sum(dim=1, keepdim=True)
cam = torch.relu(weighted)
```

La media produce un peso por canal; después sumamos las activaciones ponderadas y eliminamos la parte negativa. El código calcula el gradiente con `torch.autograd.grad`, amplía el mapa a `32 × 32` y libera el hook que recogió la activación. Si el mapa es constante, la normalización para la figura devuelve ceros en vez de dividir entre cero.

Para ejecutar las pruebas desde el repositorio de ejemplos, con la imagen de contenedor disponible:

```bash
docker run --rm --network none --cpus 2 --memory 2g \
  --user "$(id -u):$(id -g)" -v "$PWD/packages:/work" \
  -w /work/vision-gradcam --entrypoint python \
  quay.io/jupyter/pytorch-notebook@sha256:7d0701eb4492de8facbb90845c7d4d4dd9da84d3f72e321f5f7be1962047ad11 \
  -m unittest -v test_gradcam.py
```

El informe archivado contiene la imagen, la ROI, los mapas, los rangos y los parámetros para generar la figura. Las pruebas comprueban la combinación de canales, la normalización constante, la forma del mapa y la limpieza del hook. El laboratorio vuelve a entrenar la red anterior, por lo que otras versiones de bibliotecas o hardware podrían producir resultados diferentes.

## Preguntas que el mapa no responde por sí solo

Un área iluminada indica el resultado de este procedimiento para la salida y la capa elegidas. No es una máscara de segmentación precisa, una medida directa de certeza ni una demostración causal de que cada píxel iluminado fuera necesario para la decisión. La interpolación, la elección de capa, la escala de colores y la normalización afectan a la apariencia.

Tampoco demuestra que el modelo ignore señales espurias. Por ejemplo, podría aprovechar una marca de cámara que aparece junto a todos los positivos en entrenamiento. Un mapa que coincide parcialmente con el objeto no descarta esa dependencia ni elimina el riesgo de **data leakage** entre imágenes relacionadas.

Una revisión útil combina el mapa con otras comprobaciones:

- Comparar varias entradas, clases o regiones objetivo y capas, no solo un ejemplo atractivo.
- Comprobar el efecto de modificar o eliminar regiones, recordando que esas modificaciones pueden crear imágenes fuera de distribución.
- Evaluar el modelo con grupos separados y condiciones nuevas, como los cambios de brillo y desenfoque de la [entrega anterior](/posts/robustez-vision-desenfoque-cambios-brillo).
- Aplicar controles de sensibilidad, por ejemplo comparaciones al aleatorizar pesos o etiquetas, y definir cómo cuantificar el cambio.

El trabajo [Sanity Checks for Saliency Maps](https://proceedings.neurips.cc/paper/2018/hash/294a8ed24b1ad22ec2e7efea049b8737-Abstract.html) propone pruebas de ese tipo para estudiar si un método de saliencia depende del modelo y de los datos. Superar una comprobación concreta tampoco convierte un mapa en una explicación completa: la pregunta y el contexto siguen determinando qué evidencia necesitamos.

## Para seguir aprendiendo

- [Grad-CAM: Visual Explanations From Deep Networks](https://openaccess.thecvf.com/content_iccv_2017/html/Selvaraju_Grad-CAM_Visual_Explanations_ICCV_2017_paper.html), artículo original.
- [Sanity Checks for Saliency Maps](https://proceedings.neurips.cc/paper/2018/hash/294a8ed24b1ad22ec2e7efea049b8737-Abstract.html), sobre controles de aleatorización.
- [Código y resultados del laboratorio](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/vision-gradcam).
