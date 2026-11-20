# Catálogo de errores

- **Estado:** Borrador · base aprobada; ⏳ errores del dominio con la idea

Cada error que puede llegar al usuario está aquí. El **`code` es parte del contrato público**: el
usuario lo usa en su `catch`, así que nunca cambia ni se reutiliza.

## Jerarquía (pública)

```mermaid
classDiagram
  Error <|-- GadgetError
  GadgetError <|-- GadgetValidationError
  GadgetError <|-- GadgetStateError
  GadgetError <|-- GadgetNotFoundError
  GadgetError <|-- GadgetExternalError
  class GadgetError {
    +code: string
    +message: string
    +details?: Record~string, unknown~
    +cause?: unknown
  }
```

Equivalencia con 05/06: `DomainValidationError` → `GadgetValidationError`,
`InvalidStateTransitionError` → `GadgetStateError`, `ResourceNotFoundError` → `GadgetNotFoundError`.
En el dominio viven los errores internos; `src/index.ts` exporta solo la jerarquía pública.

## Reglas

- `code`: `GADGET_` + SCREAMING_SNAKE_CASE. Estable para siempre.
- `message`: en inglés, dice **qué pasó y qué hacer**. Puede mejorarse sin cambio de versión mayor.
- `details`: datos estructurados para depurar (nombre del campo, límite, tipo recibido). **Nunca el
  contenido de la entrada** (SEC-04).
- `cause`: el error original de un adaptador, si existe.
- Los errores se lanzan de forma síncrona en validación de opciones y se rechazan como promesa en
  operaciones asíncronas; nunca ambas cosas para la misma operación.

## Catálogo

| Código | Clase | Cuándo se lanza | Mensaje (plantilla) | Qué debe hacer el usuario | Desde |
| --- | --- | --- | --- | --- | --- |
| `GADGET_INVALID_OPTION` | Validation | Una opción de `createGadget` no es válida | `Invalid option "{name}": {reason}.` | Corregir la opción según la documentación | 0.1.0 |
| `GADGET_INVALID_INPUT` | Validation | Una entrada a una operación no es válida | `Invalid input "{field}": {reason}.` | Corregir la entrada | 0.1.0 |
| `GADGET_INPUT_TOO_LARGE` | Validation | La entrada supera el límite de tamaño | `Input "{field}" exceeds {limit}.` | Dividir la entrada o subir el límite si existe la opción | 0.1.0 |
| `GADGET_ABORTED` | State | La operación se canceló con un `AbortSignal` | `Operation aborted.` | Nada, si la cancelación fue intencional | 0.1.0 |
| ⏳ | | | | | |
