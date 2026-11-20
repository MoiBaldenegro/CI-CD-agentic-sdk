# Plan de pruebas (QA)

- **Estado:** Borrador · ⏳ Los casos concretos se escriben al aprobar las historias de usuario

## Alcance

Todo lo exportado por el paquete, en los entornos que defina [ADR-0011](../03-arquitectura/adr/0011-nombre-y-alcance-provisional.md).

## Matriz de entornos (base)

| Eje | Valores |
| --- | --- |
| Node | Versión mínima declarada en `engines`, LTS activa y la versión actual |
| Sistema | Ubuntu, Windows y macOS en CI |
| Sistema de módulos | ESM (`import`) y CommonJS (`require`) |
| TypeScript del consumidor | Versión mínima soportada y la última, con `moduleResolution` `node16` y `bundler` |
| Navegadores | ⏳ Solo si el producto corre en navegador |

## Formato de caso de prueba

| Campo | Contenido |
| --- | --- |
| ID | `CP-<historia>-<n>` (por ejemplo `CP-HU03-2`) |
| Trazabilidad | Historia, criterio de aceptación, `RF-`/`RNF-`/`RN-` |
| Precondiciones | Estado inicial |
| Pasos | Numerados |
| Resultado esperado | Observable y verificable |
| Automatizado | Sí (ruta del spec) / No (motivo) |

## Pruebas exploratorias antes de cada versión mayor

- Instalar el paquete publicado desde npm en un proyecto vacío y seguir solo el README.
- Probar las entradas inválidas del catálogo de errores y comprobar mensajes y códigos.
- Revisar la documentación TSDoc desde el editor (autocompletado y ejemplos).

## Casos

⏳ Se generan a partir de [historias de usuario](../02-requisitos/historias-de-usuario.md).

## Criterio de salida de una versión

Sin defectos abiertos de severidad crítica o alta, todos los `CP-` automatizados en verde y la
prueba de humo del paquete publicado pasando.
