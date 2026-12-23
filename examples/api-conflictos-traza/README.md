# Traza local de errores

`service.mjs` y `problems.mjs` son copias congeladas del laboratorio
[api-validation-errors](https://github.com/luckys/luisrc-blog-examples/tree/main/packages/api-validation-errors),
tomadas el 23 de diciembre de 2026. La traza llama directamente esas funciones;
no arranca HTTP, no usa Zod y no prueba futuras versiones del repositorio original.
El UUID fijo es un marcador para que la salida sea reproducible.

```sh
node --test examples/api-conflictos-traza/experiment.test.mjs
node examples/api-conflictos-traza/run.mjs
```
