# Backlog

- **Estado:** ⏳ nace del PRD

## Épica 0 · Esqueleto del proyecto (no depende de la idea)

Se crea al aprobar los niveles 1–4, antes de cualquier funcionalidad:

| ID | Tarea | Criterio de salida |
| --- | --- | --- |
| T-001 | Estructura de carpetas de la [arquitectura interna](../05-estandares/arquitectura-interna.md) con `ValueObject`, errores base y `createCore` vacío | `pnpm verify` en verde |
| T-002 | Herramientas: TypeScript estricto, tsup, Jest, ESLint con reglas de capas, Prettier | Una violación de capas a propósito hace fallar el lint |
| T-003 | API Extractor y `etc/*.api.md` | Cambiar un tipo exportado hace fallar `api:check` |
| T-004 | Prueba del paquete (`test/package`, ESM y CJS) + publint + attw + size-limit | Corre en CI |
| T-005 | `ci.yml` y `release.yml` con Changesets y Trusted Publishing | Una versión `0.0.1-next.0` publicada con provenance en la etiqueta `next` |
| T-006 | Archivos de comunidad, plantillas de issue/PR, protección de `main`, Dependabot | Revisado con el checklist |

## Épicas del producto

⏳
