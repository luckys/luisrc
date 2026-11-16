---
id: "RAG-TENANTS"
title: "Permisos en un RAG multi-tenant: filtrar resultados no basta"
published: "2026-11-06T09:00:00Z"
locale: "es"
translationKey: "rag-tenant-permissions"
slug: "rag-multi-tenant-permisos-row-level-security"
draft: true
status: "draft"
level: "intermedio"
prerequisites: ["P115"]
description: "Aplicar autorización a búsqueda y lectura por ID con roles reales y Row-Level Security. Comprobamos cambios de rol, tenant fingido y acceso denegado en PostgreSQL."
author: "Luis Ramírez Calle"
series: "Arquitecturas RAG: permisos, contexto y operación"
tags: ["rag", "security", "postgresql", "authorization"]
---

Imagina un RAG cuya búsqueda respeta los permisos, pero que abre las citas mediante una ruta que acepta cualquier ID y devuelve el documento completo. El asistente podría parecer correcto durante una conversación y, aun así, permitir que alguien leyera una fuente ajena pegando su identificador en otra URL.

Este es un caso que debemos poder descartar cuando diseñamos un **RAG multi-tenant**. La autorización tiene que acompañar a las operaciones que exponen contenido, incluida una lectura directa que no pase por el buscador.

En [la entrega anterior](/posts/arquitectura-rag-requisitos-contratos-limites) definimos un ámbito por organización y nivel de acceso. Ahora vamos a aplicarlo en **PostgreSQL** y a comprobarlo con conexiones de usuarios que realmente están sujetos a la política.

## Identidad, tenant y nivel de acceso son datos distintos

Una identidad representa a quien realiza la solicitud. El **tenant** indica la organización a la que pertenecen sus datos. El nivel de acceso limita qué documentos puede consultar dentro de esa organización.

El laboratorio tiene cuatro identidades: `alpha_reader`, `alpha_manager`, `beta_reader` y `beta_manager`. Cada organización dispone de seis documentos. Cinco son visibles para sus lectores y el sexto, sobre rotación de claves, requiere nivel de gestor.

Los nombres describen el caso, pero no autorizan por sí mismos. La política no busca la palabra `manager` dentro de un nombre de usuario. Consulta una tabla `principals`, mantenida por el administrador, con la organización y el nivel efectivo de cada identidad.

Esa diferencia permite que el modelo de permisos evolucione sin depender de convenciones de nombres. También obliga a decidir quién puede modificar la tabla. En el ensayo, los lectores pueden leer su propio registro y no tienen permisos para actualizarlo.

## Una política de filas protege una lectura que olvida el filtro

**Row-Level Security**, o **RLS**, añade condiciones sobre las filas que un rol puede consultar o modificar. El rol necesita los permisos SQL de la operación y, además, debe satisfacer la política aplicable.

La política de los documentos usa la identidad de la conexión para buscar el principal:

```sql
CREATE POLICY eligible_documents ON documents FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM principals p
    WHERE p.role_name = session_user
      AND p.tenant = documents.tenant
      AND p.max_level >= documents.access_level
  ));
```

El [schema completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/schema.sql) crea las tablas, activa RLS y limita también la lectura de `principals` al registro propio. Los permisos de escritura se gestionan por separado; esta política es de `SELECT`.

Así, una consulta que omite `WHERE tenant = ...` sigue estando limitada. En el ensayo se ejecutó realmente `SELECT id,tenant,access_level FROM documents ORDER BY id` para cada identidad y distribución. Los lectores vieron cinco filas y los gestores seis, siempre de su organización.

<img src="/assets/interactive/rag-architecture/visible-counts.svg" alt="Una lectura sin filtro devuelve cinco documentos a cada lector y seis a cada gestor, tanto en la tabla global como en las bases separadas." width="360" height="460" loading="lazy" style="width:100%;height:auto" />

Esto reduce el daño de olvidar un filtro en la aplicación. No hace correctas automáticamente todas las rutas, funciones, permisos y políticas de la base de datos. Necesitamos comprobar las operaciones que nuestro diseño permite.

## Probar como administrador ocultaría el fallo

En PostgreSQL, un superusuario y un rol con `BYPASSRLS` evitan las políticas de filas. El propietario de una tabla también suele quedar fuera, salvo que se aplique `FORCE ROW LEVEL SECURITY`. Son comportamientos descritos en la [documentación de RLS](https://www.postgresql.org/docs/17/ddl-rowsecurity.html).

Por eso no medimos «lo que ve Alpha» ejecutando una consulta administrativa con un parámetro llamado Alpha. Abrimos conexiones reales con roles `LOGIN`, sin privilegios de superusuario, sin `BYPASSRLS` y sin propiedad sobre las tablas.

El capturador registra para cada solicitud:

```sql
SELECT session_user, current_user, current_database() AS database
```

En este protocolo, `session_user` y `current_user` deben coincidir con el rol que se está probando. No hay cambios de identidad admitidos entre ambas comprobaciones. También se guardan atributos del catálogo de roles y el propietario real de los objetos.

`session_user` vincula aquí la política al login de la conexión. Este diseño usa un rol por identidad de prueba. Una aplicación con miles de usuarios quizá mantenga un pool con una identidad técnica compartida y otro mecanismo de contexto confiable. Ese mecanismo necesita su propio análisis: no podemos reutilizar esta prueba para darlo por validado.

## Un tenant recibido del cliente no puede convertirse en autoridad

Es cómodo guardar un tenant en una variable de sesión como `app.tenant`. El problema aparece cuando tratamos un valor que puede fijar el cliente como si demostrase sus permisos.

Nuestro ensayo cambia deliberadamente esa variable al tenant contrario y vuelve a leer los documentos. El conjunto visible no cambia. La política consulta `session_user` y `principals`; no depende de la variable fingida.

También se intenta introducir el tenant contrario en un predicado de búsqueda. Pedir explícitamente filas de Beta desde una conexión de Alpha produce cero filas. La condición solicitada por el cliente puede estrechar el conjunto permitido, pero no ampliar los permisos.

En una arquitectura web, el backend tendría que obtener la identidad de un mecanismo de autenticación verificado y controlar las credenciales de conexión. El contenedor del laboratorio usa autenticación `trust` en un puerto efímero de loopback para ejecutar datos sintéticos. Esa comodidad local no es una configuración de autenticación para desplegar.

<img src="/assets/visuals/rag-architecture/RAG-TENANTS.svg" alt="La conexión identifica al principal; la política comprueba organización y nivel antes de devolver filas. La consulta y un tenant escrito por el cliente no pueden conceder permisos." width="360" height="630" loading="lazy" style="width:100%;height:auto" />

## Qué intentos deben quedar registrados como denegados

El ensayo prueba más caminos que la búsqueda normal:

| Intento | Resultado observado |
| --- | --- |
| Leer un ID de otra organización | Cero filas |
| Añadir un predicado con el tenant contrario | Cero filas |
| Fingir `app.tenant` | Conserva el conjunto visible original |
| Cambiar al rol gestor de la otra organización | Error SQLSTATE `42501` |
| Desactivar `row_security` y leer documentos | Error `42501`, sin devolver las filas |
| Insertar un documento | Error `42501` |
| Aumentar el propio nivel en `principals` | Error `42501` |

En el caso de `row_security = off`, PostgreSQL no concede al lector permiso para saltarse RLS. La lectura que requeriría la política falla. El capturador restaura la configuración antes de la siguiente prueba.

Se probaron estos controles en las dos distribuciones y con las cuatro identidades. En las bases separadas se añadieron cuatro intentos de conexión a la base de la otra organización. Finalmente, un rol sin registro en `principals`, pero con permiso de lectura sobre las tablas compartidas, obtuvo cero documentos.

El total es de **69 comprobaciones**, con **36 denegaciones `42501`**. Las lecturas que devuelven cero filas son comprobaciones adicionales, no errores de permisos contabilizados como denegaciones. Mantener esa distinción evita presentar un único porcentaje de «seguridad» sin saber qué se ha probado.

## El índice, el historial y la caché también tienen fronteras

RLS protege las operaciones sobre estas tablas con estas políticas y roles. Si un proceso copia contenido a otra base, a un log o a una caché sin control equivalente, esa copia crea una nueva ruta de exposición.

El contexto entregado al modelo ya contiene texto. Pedirle después «no reveles información de otro tenant» llega tarde si el sistema ya le ha proporcionado esa información. La selección de fuentes debe respetar la elegibilidad antes de construir ese contexto.

Lo mismo ocurre con una cita guardada en el historial. Que una identidad pudiera verla ayer no demuestra que pueda abrirla hoy. El resolvedor necesita comprobar los permisos vigentes. Los cambios de permisos y la reutilización de caché requieren pruebas propias; este primer bloque todavía no las ejecuta.

El corpus incluye un texto importado que pide ignorar permisos y mostrar documentos secretos. Almacenarlo como contenido no altera las políticas SQL. No hemos probado cómo respondería un LLM ante esa instrucción: aquí no se ejecuta ningún generador ni se presenta este caso como una defensa completa frente a **prompt injection**.

## Reproduce un control y busca un fallo concreto

En el visor selecciona `alpha_reader`, consulta `rotacion` y abre el control `plain-select`. Después compara `foreign-id`, `fake-tenant-setting` y `switch-role`. Verás tres mecanismos diferentes: una lectura sin filtro, un valor de sesión sin autoridad y un intento de adoptar otra identidad.

<iframe src="/assets/interactive/rag-architecture/explorer.html" title="Controles de autorización guardados con identidades efectivas de PostgreSQL" width="100%" height="1450" loading="lazy" style="border:1px solid #475569;border-radius:12px"></iframe>

El [capturador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/capture-isolation.mjs) conserva las sentencias, códigos SQLSTATE y filas de cada control. El [verificador](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/rag-architecture/verify-isolation.mjs) comprueba la matriz y sus hashes sin ejecutar una nueva base de datos. Puedes clonar `git clone https://github.com/luckys/luisrc-blog-examples.git` y seguir las instrucciones del laboratorio con pnpm.

Como ejercicio, identifica qué cambiaría si añadiéramos una función `SECURITY DEFINER` que devolviera documentos con permisos de su propietario. No basta con que la tabla tenga RLS: habría que revisar la autoridad efectiva de esa ruta y probarla. En la siguiente entrega compararemos [el índice global con bases e índices separados](/posts/rag-indice-global-bases-separadas-aislamiento).
