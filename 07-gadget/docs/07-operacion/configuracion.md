# Configuración y variables de entorno

- **Estado:** Borrador · ⏳ las opciones concretas llegan con el contrato

## Principio

Una librería **no lee variables de entorno por su cuenta**: recibe opciones explícitas en su
función de creación. Leer `process.env` dentro del paquete lo ata a Node, sorprende al usuario y
dificulta las pruebas. Si el producto tiene CLI, **solo la CLI** traduce variables de entorno y
argumentos a opciones.

## Opciones de la API

| Opción | Tipo | Por defecto | Validación (VO) | Descripción |
| --- | --- | --- | --- | --- |
| ⏳ | | | | |

Se resuelven en `src/config/<ctx>.config.ts` (equivalente a `src/global/*.config.ts` de 05/06):
opciones públicas → settings internos con valores por defecto, validados con VOs. Una opción
inválida lanza un error del catálogo con código `GADGET_INVALID_OPTION`.

## Variables de entorno (solo CLI, si existe)

| Variable | Equivale a la opción | Por defecto |
| --- | --- | --- |
| ⏳ | | |

## Variables del entorno de desarrollo y CI

| Variable | Dónde | Uso |
| --- | --- | --- |
| `CI` | GitHub Actions | Desactiva modo observador y colores |
| — | — | La publicación usa Trusted Publishing (OIDC): **no hay `NPM_TOKEN`** ([ADR-0007](../03-arquitectura/adr/0007-semver-changesets-y-provenance.md)) |
