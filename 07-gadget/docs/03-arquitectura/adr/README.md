# Architecture Decision Records

Un ADR por decisión importante: su contexto, la opción elegida, las alternativas descartadas y las
consecuencias. Sirven para que nadie "arregle" algo que estaba así a propósito.

## Reglas

- Se numeran en orden y **no se reescriben**. Si una decisión cambia, se crea un ADR nuevo que
  *reemplaza* al anterior, y el viejo pasa a `Reemplazado por ADR-XXXX`.
- Estados: `Propuesto` → `Aceptado` | `Rechazado`; luego, opcionalmente, `Reemplazado` u `Obsoleto`.
- Un PR que contradiga un ADR `Aceptado` no se fusiona; primero se propone el ADR nuevo.
- Plantilla: [0000-plantilla.md](0000-plantilla.md).

## Índice

| # | Decisión | Estado |
| --- | --- | --- |
| [0001](0001-registrar-decisiones-con-adrs.md) | Registrar las decisiones de arquitectura con ADRs | Aceptado |
| [0002](0002-arquitectura-hexagonal-como-05-y-06.md) | Arquitectura hexagonal y estructura de carpetas de 05/06 | Aceptado |
| [0003](0003-typescript-estricto-y-build-dual.md) | TypeScript estricto y paquete dual ESM + CJS con tsup | Aceptado |
| [0004](0004-pruebas-con-jest.md) | Pruebas con Jest y ts-jest, junto al código | Aceptado |
| [0005](0005-pnpm.md) | pnpm como gestor de paquetes | Aceptado |
| [0006](0006-licencia-mit.md) | Licencia MIT | Aceptado |
| [0007](0007-semver-changesets-y-provenance.md) | SemVer, Changesets y publicación con provenance desde CI | Aceptado |
| [0008](0008-trunk-based-y-conventional-commits.md) | Trunk-based development y Conventional Commits | Aceptado |
| [0009](0009-api-publica-minima-y-verificada.md) | API pública mínima, con un solo punto de entrada y reporte verificado | Aceptado |
| [0010](0010-cero-dependencias-de-runtime.md) | Cero dependencias de runtime salvo excepción aprobada | Aceptado |
| [0011](0011-nombre-y-alcance-provisional.md) | Nombre y entorno de ejecución provisionales | Propuesto |
