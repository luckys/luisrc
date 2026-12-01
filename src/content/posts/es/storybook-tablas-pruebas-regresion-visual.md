---
id: FRONTEND-STORYBOOK-TABLE
title: 'Una tabla en Storybook: documentar estados y detectar cambios visuales'
published: 2026-10-17T05:05:30Z
locale: es
translationKey: frontend-storybook-table-visual-testing
slug: storybook-tablas-pruebas-regresion-visual
draft: true
status: draft
level: intermedio
prerequisites: [P072]
description: 'Construye una tabla independiente de la API, documenta estados en Storybook y compara capturas locales sin confundirlas con una auditoría de accesibilidad.'
author: 'Luis Ramírez Calle'
series: 'Frontend y tiempo real'
tags: ['react', 'storybook', 'design-system', 'testing', 'accesibilidad']
---

Una tabla puede verse bien con tres filas cortas y romperse cuando llega un texto largo o cuando no hay resultados. Si esos estados solo aparecen por casualidad al navegar por la aplicación, revisarlos en cada cambio se vuelve difícil.

En [componentes y contratos](/posts/componentes-design-system-contratos-estados) creamos un catálogo sencillo. Ahora aislaremos una tabla en **Storybook**, prepararemos sus estados y compararemos capturas. La intención es detectar cambios que merecen revisión, no decidir automáticamente si un diseño es correcto.

## El componente recibe datos, no conoce la API

La tabla acepta `rows` y `loading`. No decide de dónde vienen las filas, no llama a `fetch` y no interpreta errores de negocio; esas responsabilidades siguen en el consumidor.

```jsx
export function DeliveryTable({ rows, loading = false }) {
  return (
    <div role="region" aria-label="Tabla de entregas" tabIndex={0}>
      <table aria-busy={loading}>
        <caption>Entregas de la página actual</caption>
        <thead>
          <tr><th scope="col">Identificador</th><th scope="col">Descripción</th></tr>
        </thead>
        <tbody>
          {loading ? <tr><td colSpan={2}>Cargando entregas…</td></tr>
            : rows.length === 0 ? <tr><td colSpan={2}>No hay entregas en esta página.</td></tr>
            : rows.map((row) => <tr key={row.id}><th scope="row">{row.id}</th><td>{row.name}</td></tr>)}
        </tbody>
      </table>
    </div>
  )
}
```

El [código completo](https://github.com/luckys/luisrc-blog-examples/blob/main/packages/design-system-table/src/DeliveryTable.jsx) añade las clases de presentación. La región puede recibir foco para que el área desplazable sea alcanzable con teclado; `caption`, encabezados y scopes expresan la estructura de la tabla. Estas decisiones ayudan, pero no sustituyen una revisión con lectores de pantalla y otras tecnologías de asistencia.

## Una historia por estado relevante

Una **story** presenta el componente con unos datos concretos. Creamos cuatro: vacío, con filas, texto largo y carga. La configuración de React con Vite y los datos son locales; Storybook no necesita consultar nuestro servidor de pedidos. [Storybook para React con Vite](https://storybook.js.org/docs/get-started/frameworks/react-vite).

```jsx
export default { title: 'Components/DeliveryTable', component: DeliveryTable }

export const Empty = { args: { rows: [] } }
export const Populated = {
  args: { rows: [{ id: 'env-001', name: 'Cuaderno' }] },
}
export const Loading = { args: { rows: [], loading: true } }
```

La historia de texto largo usa una descripción extensa y se prueba a 360 píxeles de viewport. En la primera revisión del laboratorio, el encabezado «Identificador» se partía en varios fragmentos. Ajustamos el ancho mínimo de la columna antes de generar la referencia definitiva del experimento:

<img src="/assets/visuals/realtime-frontend/tabla-storybook-texto-largo.png" alt="Tabla de entregas en una ventana estrecha: el identificador permanece legible y la descripción larga se distribuye en varias líneas." width="328" height="284" loading="lazy" />

La captura muestra un caso concreto, no garantiza que cualquier contenido o tamaño de pantalla vaya a funcionar. Tampoco representa una aprobación final del diseño: las referencias del ejercicio siguen pendientes de revisión por el equipo que las vaya a usar.

## Compara imágenes sin aceptar cambios a ciegas

La prueba abre cada historia del Storybook previamente construido con Chromium y captura solo la región de la tabla. Fija viewport de `360 × 640`, escala 1, idioma, esquema de color y movimiento reducido. Espera a que las fuentes estén listas antes de capturar.

La comparación usa **pixelmatch** con un umbral de comparación de `0,1` y permite hasta 20 píxeles distintos. Son valores elegidos para este laboratorio, no una tolerancia universal. Si cambian las dimensiones o se supera el límite, la prueba falla:

```js
const expected = PNG.sync.read(await readFile(baselinePath))
const actual = PNG.sync.read(await table.screenshot({ animations: 'disabled' }))

if (expected.width !== actual.width || expected.height !== actual.height) {
  throw new Error('Las dimensiones han cambiado')
}
const changed = pixelmatch(
  expected.data, actual.data, null,
  expected.width, expected.height, { threshold: 0.1 },
)
if (changed > 20) throw new Error('Revisar el cambio visual')
```

El fragmento resume la comparación; el script completo acumula los fallos de las cuatro historias. En la ejecución local, las capturas posteriores coincidieron con las referencias en los cuatro casos. Después inyectamos un cambio de color deliberado: el test falló con más de 13 000 píxeles distintos en cada historia. Las referencias no se modificaron durante esa prueba negativa.

Una diferencia puede ser un defecto, un cambio deseado o una variación del navegador y las fuentes. Antes de actualizar una imagen de referencia, revisa qué cambió y por qué. La [documentación de Playwright sobre capturas](https://playwright.dev/docs/test-snapshots) también advierte que el entorno influye en el resultado.

## Comprueba algo más que la imagen

El laboratorio verifica que la tabla tiene el caption esperado, muestra el mensaje de vacío y expone `aria-busy` durante la carga. En la historia con filas, usa `Tab` y comprueba que la región recibe foco; esa captura incluye el foco visible.

Estas comprobaciones no prueban todas las combinaciones de teclado, contraste o lectores de pantalla. Una captura tampoco verifica que una petición se haya guardado, que una fila pertenezca a la cuenta correcta o que un mensaje se anuncie. Las pruebas visuales complementan las pruebas funcionales y la revisión de accesibilidad.

## Ejecuta el ejemplo

El [repositorio de ejemplos](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/design-system-table) contiene el componente, las historias, las referencias experimentales y los tests:

```bash
git clone https://github.com/luckys/luisrc-blog-examples.git
cd luisrc-blog-examples/packages/design-system-table
pnpm install --ignore-workspace --ignore-scripts --frozen-lockfile --config.strict-dep-builds=false
STORYBOOK_DISABLE_TELEMETRY=1 pnpm --ignore-workspace exec storybook build --output-dir .artifacts/storybook --quiet
pnpm --ignore-workspace exec playwright install chromium --only-shell
node tests/visual.mjs
```

La prueba sirve el Storybook generado en loopback y bloquea solicitudes ajenas a ese origen. Las referencias se generaron en Linux con Chromium Headless Shell 141.0.7390.37 y fuentes del sistema. Si cambia el entorno pueden aparecer diferencias que requieran revisión. El README explica también cómo generar una nueva referencia de forma explícita y cómo ejecutar la prueba negativa.

El componente se compiló y empaquetó en un tarball **local**, con React como dependencia externa y una ruta pública para su CSS. El paquete permanece privado y no se ha publicado en ningún registro. Esto demuestra el empaquetado del ejemplo, no un proceso completo de distribución o versionado compartido.

## Referencias

- [Storybook: React con Vite](https://storybook.js.org/docs/get-started/frameworks/react-vite).
- [Playwright: comparaciones visuales](https://playwright.dev/docs/test-snapshots).
- [WAI: tablas accesibles](https://www.w3.org/WAI/tutorials/tables/).
