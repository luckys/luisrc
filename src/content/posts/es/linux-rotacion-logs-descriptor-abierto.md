---
id: P004-LOG-FD
title: 'Un log borrado que sigue abierto: qué ocurre al rotar un archivo en Linux'
published: 2026-12-06T15:15:00Z
locale: es
translationKey: linux-log-rotation-open-file-descriptor
slug: linux-rotacion-logs-descriptor-abierto
draft: true
status: draft
level: intermedio
prerequisites: [P004]
description: 'Sigue un descriptor a través de un renombrado, un borrado y una reapertura para diagnosticar una rotación de logs.'
author: 'Luis Ramírez Calle'
series: 'Computación, sistemas y redes'
tags: [linux, logs, sistemas-operativos, observabilidad]
---

Rotas `service.log` y creas un archivo nuevo con el mismo nombre. Sin embargo, la aplicación continúa escribiendo en el archivo anterior. Después borras el rotado, pero el proceso todavía lo tiene abierto. ¿Por qué una ruta nueva no cambia automáticamente el destino de un descriptor ya existente?

La entrega sobre [diagnóstico de procesos y señales](/posts/linux-diagnosticar-procesos-puertos-senales) presenta las herramientas generales. Aquí vamos a seguir la identidad del archivo en una secuencia controlada y a decidir qué información necesitamos antes de intervenir en un servicio real.

## La ruta y el descriptor son cosas distintas

Cuando un proceso abre un archivo, recibe un descriptor que le permite operar sobre la descripción de archivo abierta. Esa referencia no se actualiza automáticamente para apuntar a otro archivo porque se haya reutilizado el nombre. [`open(2)`](https://man7.org/linux/man-pages/man2/open.2.html) describe la relación entre el descriptor y la descripción abierta.

```text
antes:   service.log ──→ archivo A ←── descriptor del proceso
renombrar y crear:
         service.log.1 → archivo A ←── descriptor del proceso
         service.log   → archivo B
reabrir: service.log   → archivo B ←── descriptor nuevo
```

La identidad local del archivo se comprueba mediante la pareja dispositivo e inode, no solo el nombre de la ruta. Los números de inode por sí solos no son identificadores globales o permanentes.

## Un proceso escritor y una rotación controlada

El [laboratorio](/assets/laboratorios/linux-log-descriptor.zip) arranca un proceso hijo, abre un archivo en un directorio temporal y coordina las operaciones por entrada y salida estándar. No modifica logs reales ni envía señales a otros servicios. En Linux 7.0.0-44 y Python 3.12.3 observamos:

| Momento | Descriptor del hijo | Contenido del `service.log` nuevo |
| --- | --- | --- |
| Tras renombrar el anterior y crear otro | Sigue en el archivo original y escribe `despues` allí | Vacío |
| Tras eliminar el nombre del archivo rotado | El archivo original sigue abierto, con cero enlaces y su contenido accesible por descriptor | Vacío |
| Tras reabrir `service.log` | Apunta a un archivo de identidad distinta | Contiene `nuevo` |

<iframe src="/assets/interactive/linux-log-descriptor/explorer.html" title="Estados del descriptor durante la rotación de un log" loading="lazy" width="100%" height="380" style="border:1px solid #475569;border-radius:12px" sandbox="allow-scripts allow-same-origin"></iframe>

[Abre el visor](/assets/interactive/linux-log-descriptor/explorer.html). Muestra el resultado archivado de la prueba; no lee archivos del dispositivo.

El hijo utiliza `fstat` para consultar la identidad y el número de enlaces del archivo abierto. También lee su contenido mediante el mismo descriptor y observa que `/proc/self/fd/<fd>` muestra el sufijo `(deleted)` tras eliminar el nombre. El nuevo archivo es distinto aunque tenga la ruta anterior.

## Borrar un nombre no siempre libera el archivo en ese momento

[`unlink(2)`](https://man7.org/linux/man-pages/man2/unlink.2.html) elimina un nombre. Si era el último enlace y todavía hay procesos con el archivo abierto, el archivo permanece hasta que se cierre la última referencia abierta correspondiente. El experimento observa esa situación con un descriptor y `st_nlink == 0`; no mide directamente bloques liberados ni reproduce snapshots, otros descriptores o peculiaridades de todos los sistemas de archivos.

Esto ayuda a investigar por qué el espacio que ve `df` puede diferir de lo que encuentras sumando archivos accesibles con `du`, pero esa diferencia tiene más causas posibles: puntos de montaje, permisos, archivos dispersos, reservas o snapshots, entre otras. No concluyas que un log borrado es la causa sin comprobar las referencias y el sistema de archivos concretos.

## Una reapertura coordinada

En el experimento el proceso abre la ruta nueva, cierra su descriptor antiguo y escribe en el nuevo. En producción, utiliza el mecanismo de reapertura que documente el servicio y comprueba su resultado; **no asumas que enviar `SIGHUP` siempre significa reabrir logs**. El significado de esa señal depende del programa y una acción incorrecta puede afectar al servicio.

Las estrategias de rotación también tienen costes. Renombrar y solicitar reapertura exige coordinación entre rotador y escritor. La opción `copytruncate` copia y después trunca el archivo original, pero puede perder entradas escritas en el intervalo entre ambas operaciones; así lo advierte el [manual de logrotate](https://man7.org/linux/man-pages/man8/logrotate.8.html). La elección depende del servicio, la tolerancia a pérdida y el destino de logs; otra alternativa es que la aplicación escriba a salida estándar y un sistema de recogida gestione la persistencia.

Para observar un proceso autorizado en Linux, `/proc/<pid>/fd/` muestra enlaces para sus descriptores abiertos; el acceso puede estar restringido. Herramientas como `lsof` también pueden ayudar, si están disponibles y con los permisos adecuados. Antes de actuar, identifica el proceso, el montaje, la identidad del archivo y el procedimiento de reapertura del servicio.

## Reproducir

En Linux con `/proc` montado y Python 3, desde la raíz del blog:

```bash
python3 examples/linux-log-descriptor/run.py
python3 -m unittest discover -s examples/linux-log-descriptor -v
```

La prueba comprueba identidad, contenido, eliminación y reapertura en un directorio temporal. No ejecuta `logrotate`, no prueba señales, no mide espacio de disco ni valida el comportamiento de un sistema de logging distribuido.

**Ejercicio:** elimina la operación de reapertura en una copia del laboratorio y verifica que el archivo nuevo sigue vacío después de escribir mediante el descriptor antiguo. Después restaura la reapertura y comprueba que la nueva línea aparece en el archivo visible. Explica por qué la ruta sola no era suficiente para predecir el destino.

## Referencias

Consultadas el 21 de diciembre de 2026: [Linux `open(2)`](https://man7.org/linux/man-pages/man2/open.2.html), [`unlink(2)`](https://man7.org/linux/man-pages/man2/unlink.2.html), [`proc_pid_fd(5)`](https://man7.org/linux/man-pages/man5/proc_pid_fd.5.html) y [`logrotate(8)`](https://man7.org/linux/man-pages/man8/logrotate.8.html).
