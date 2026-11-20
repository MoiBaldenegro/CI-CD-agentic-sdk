# Guía de arquitectura interna

- **Estado:** Aprobado · **Base:** [ADR-0002](../03-arquitectura/adr/0002-arquitectura-hexagonal-como-05-y-06.md)

Esta guía hace operativa la estructura de 05/06 para una librería. Si algo aquí contradice un ADR,
manda el ADR y esta guía se corrige.

## Árbol de carpetas

```text
07-gadget/
├── libs/<ctx>/                          # núcleo: sin E/S, sin dependencias de runtime
│   ├── tsconfig.lib.json
│   └── src/
│       ├── index.ts                     # reexporta el núcleo (uso interno del paquete)
│       ├── <ctx>.tokens.ts              # un Symbol por puerto de salida
│       ├── <ctx>-core.ts                # createCore(options): composición (≈ factory-core.module)
│       └── core/
│           ├── domain/
│           │   ├── <Agregado>.entity.ts           # entidad + Primitives + create/fromPrimitives
│           │   ├── value-objects/<grupo>/<Nombre>.vo.ts
│           │   ├── value-objects/ValueObject.ts
│           │   ├── exceptions/                    # errores de dominio (ver catálogo)
│           │   ├── outbound/<Nombre>.port.ts      # puertos de salida (interfaces)
│           │   └── services/
│           │       ├── <Protocolo>.ts             # funciones puras de dominio
│           │       ├── <Nombre>Service.ts         # servicio de dominio con estado/puertos
│           │       ├── contracts/<Nombre>Service.port.ts
│           │       └── tests/*.spec.ts
│           └── application/
│               ├── <Ctx>Settings.ts
│               ├── use-cases/<grupo>/<Verbo><Sustantivo>.use-case.ts
│               ├── use-cases/<grupo>/tests/*.spec.ts
│               └── services/<Grupo>ApplicationService.ts   # fachadas
├── src/                                 # el paquete publicado
│   ├── index.ts                         # ÚNICA API pública (ADR-0009)
│   ├── create-<ctx>.ts                  # arma adaptadores + createCore con opciones resueltas
│   ├── config/<ctx>.config.ts           # opciones públicas → settings con valores por defecto
│   ├── infrastructure/<tecnología>/     # adaptadores que implementan puertos
│   │   └── tests/*.spec.ts
│   └── cli/                             # solo si el producto tiene CLI (ADR-0011)
├── test/package/                        # prueba dist/ como lo usaría alguien (ESM y CJS)
├── etc/<paquete>.api.md                 # reporte de API Extractor (contrato)
└── docs/
```

## Reglas de dependencia

| Capa | Puede importar | No puede importar |
| --- | --- | --- |
| `core/domain` | Solo `core/domain` | `application`, `src/**`, Node built-ins con E/S (`fs`, `net`, `child_process`…), paquetes externos |
| `core/application` | `core/domain` | `src/**`, E/S |
| `<ctx>-core.ts` | `core/**`, tokens | `src/**` |
| `src/infrastructure` | `lib/<ctx>` (vía su `index.ts`), Node built-ins, peer deps | `core/**` por ruta relativa profunda |
| `src/index.ts` | `create-<ctx>.ts`, tipos y errores públicos | Entidades, casos de uso, adaptadores (no se exportan) |

Se verifican con `eslint-plugin-boundaries` (o `import/no-restricted-paths`) en CI. Un PR que
necesite romper una regla necesita ADR.

## Convenciones por tipo de archivo (iguales a 05/06)

- **Value object** (`X.vo.ts`): extiende `ValueObject<Props>`, constructor privado, fábricas
  estáticas `from(raw: unknown)` (valida y lanza `DomainValidationError` con código) y, si aplica,
  `of(valor tipado)`. Inmutable. Métodos que expresan reglas (`canAdvanceTo`, `isUrgent`).
- **Entidad** (`X.entity.ts`): exporta `XPrimitives` (objeto plano serializable, fechas en ISO),
  `X.create(...)` y `X.fromPrimitives(...)`; los cambios de estado devuelven `XPrimitives` nuevas.
- **Puerto de salida** (`X.port.ts`): `interface` en `domain/outbound`. Lo implementa un adaptador
  en `src/infrastructure`. Su token vive en `<ctx>.tokens.ts`.
- **Caso de uso** (`VerboSustantivo.use-case.ts`): una clase, un método público `execute()`,
  dependencias por constructor (puertos o contratos de servicio, nunca adaptadores concretos).
- **Servicio de aplicación** (`XApplicationService.ts`): fachada delgada que agrupa casos de uso;
  es lo que usa `create-<ctx>.ts`.
- **Composición** (`<ctx>-core.ts`): `createCore(options: CoreOptions)` recibe los adaptadores ya
  construidos y devuelve los servicios de aplicación. Es el equivalente explícito de
  `FactoryCoreModule.registerAsync`: sin magia de DI, solo constructores.
- **Imports internos de la librería con sufijo `.js`** (ESM), igual que en `libs/factory` de 06.

## Patrones

**Permitidos:** dobles en memoria de cada puerto para pruebas; funciones puras para protocolos;
`Result` explícito solo en fronteras donde lanzar sería peor (documentado en el catálogo de errores).

**Prohibidos:**
- `any` (usar `unknown` y validar con un VO).
- Estado global mutable o singletons a nivel de módulo (todo se crea en `createCore`).
- Clases "util" o "helpers" genéricas: la lógica vive en el VO o servicio que la posee.
- Lanzar `Error` genérico desde el dominio: siempre un error del [catálogo](../04-diseno/catalogo-de-errores.md).
- `console.*` en el código publicado (ver [observabilidad](../07-operacion/observabilidad.md)).
- Exportar desde `src/index.ts` algo que no esté en el [contrato](../04-diseno/contrato-api-publica.md).
