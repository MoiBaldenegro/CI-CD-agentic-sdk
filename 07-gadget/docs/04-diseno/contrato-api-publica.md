# Contrato de la API pública

- **Estado:** Borrador · reglas aprobadas; ⏳ la superficie concreta llega con la idea
- **Base:** [ADR-0009](../03-arquitectura/adr/0009-api-publica-minima-y-verificada.md), [ADR-0007](../03-arquitectura/adr/0007-semver-changesets-y-provenance.md)

> Para una librería, el equivalente de OpenAPI es su **superficie de TypeScript**. Este documento
> es el contrato *contract-first*: se aprueba antes de escribir el código, y luego API Extractor
> (`etc/<paquete>.api.md`) lo verifica en cada PR. Si el producto expone HTTP, eventos o una CLI, se
> agregan aquí su OpenAPI, AsyncAPI o la especificación de comandos.

## Forma general (prevista)

```ts
import { createGadget, GadgetError } from '<paquete>';

const gadget = createGadget({ /* options */ });  // valida opciones; lanza GadgetError si son inválidas
const result = await gadget.<operación>(/* input */);
```

- **Una función de creación** (`createGadget(options)`) que devuelve un objeto con las operaciones.
  Nada se ejecuta al importar.
- **Errores** como clases exportadas con `code` estable (ver [catálogo](catalogo-de-errores.md)).
- Tipos de opciones, entradas y resultados exportados con `export type`.

## Superficie exportada

| Símbolo | Tipo | Estabilidad | Descripción | Desde |
| --- | --- | --- | --- | --- |
| `createGadget` | función | ⏳ | | 0.1.0 |
| `GadgetOptions` | tipo | ⏳ | | 0.1.0 |
| `GadgetError` | clase | ⏳ | Base de todos los errores públicos | 0.1.0 |
| ⏳ | | | | |

Etiquetas de estabilidad (TSDoc): `@public` (SemVer completo), `@beta` (puede cambiar en una
menor, se avisa en el changelog), `@internal` (no exportado; si aparece en el reporte, es un error).

## Qué cuenta como cambio incompatible (major)

- Quitar o renombrar un símbolo exportado, una opción o un campo de un resultado.
- Hacer obligatorio un parámetro u opción que era opcional.
- Estrechar el tipo de un parámetro o ampliar el de un resultado (por ejemplo, agregar un valor a una unión que el usuario recibe).
- Cambiar el `code` de un error o la condición en que se lanza.
- Subir la versión mínima de Node o quitar ESM/CJS.

**No** es incompatible: agregar símbolos u opciones opcionales, ampliar los tipos que se aceptan,
mejorar el texto de un mensaje de error (el `code` no cambia), mejorar el rendimiento.

## Deprecación

1. Se marca con `@deprecated` + alternativa en TSDoc y en el changelog (versión menor).
2. Se mantiene al menos una versión menor completa.
3. Se elimina solo en la siguiente mayor.
