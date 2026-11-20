# Glosario de dominio (lenguaje ubicuo)

- **Estado:** Borrador · ⏳ los términos del dominio llegan con la idea

Cada término tiene **un solo significado** y **un solo nombre** en documentos, código, pruebas,
mensajes de error y la API pública. Si dos palabras parecen sinónimas, aquí se elige una y la otra
queda prohibida.

## Cómo se usa

- El nombre en código (inglés) es exactamente el de la columna **Código**.
- Un PR que introduce un término nuevo del dominio lo agrega aquí en el mismo PR.
- Si un término cambia de significado, se actualiza aquí y se busca en todo el repo.

## Términos del dominio

| Término | Código | Definición | Sinónimos prohibidos | Ejemplo |
| --- | --- | --- | --- | --- |
| ⏳ | | | | |

## Términos del proyecto (ya fijos)

| Término | Código | Definición |
| --- | --- | --- |
| Opción | `options` | Lo que el usuario pasa a la función de creación para configurar el paquete |
| Contrato público | — | Todo lo exportado por `src/index.ts`; está sujeto a SemVer ([ADR-0009](../03-arquitectura/adr/0009-api-publica-minima-y-verificada.md)) |
| Puerto | `*Port` / `*.port.ts` | Interfaz del dominio para algo externo (reloj, disco, red) |
| Adaptador | `src/infrastructure/**` | Implementación concreta de un puerto |
| Caso de uso | `*.use-case.ts` | Una operación del sistema, con un método `execute()` |
| Código de error | `code` | Identificador estable de un error ([catálogo](../04-diseno/catalogo-de-errores.md)) |
| Versión rota | — | Versión publicada que rompe un comportamiento documentado ([RB-01](../07-operacion/runbooks.md)) |
