# Requisitos no funcionales

- **Estado:** Borrador · la base está decidida; ⏳ los umbrales del dominio llegan con la idea

Cada RNF es **medible** y dice **cómo se verifica**. Un RNF sin medición es un deseo.

| ID | Categoría | Requisito | Medida | Verificación |
| --- | --- | --- | --- | --- |
| RNF-PERF-01…05 | Rendimiento | Presupuestos de tamaño, importación y tree-shaking | Ver [rendimiento](../06-calidad/rendimiento.md) | size-limit y benchmarks en CI |
| RNF-PERF-10 | Rendimiento | ⏳ Latencia de la operación principal | p95 < ⏳ ms con la entrada típica | tinybench |
| RNF-COMP-01 | Compatibilidad | Funciona en las versiones de Node de `engines` | 100 % de la matriz | CI matriz |
| RNF-COMP-02 | Compatibilidad | Se consume desde ESM y CJS, con TypeScript `node16` y `bundler` | publint y attw sin errores | CI |
| RNF-COMP-03 | Compatibilidad | Windows, macOS y Linux | Pruebas verdes en los tres | CI matriz |
| RNF-SEC-01 | Seguridad | Sin dependencias de runtime | `dependencies` vacío | revisión + CI |
| RNF-SEC-02 | Seguridad | Toda versión publicada con provenance | 100 % | npm muestra la atestación |
| RNF-SEC-03 | Seguridad | Sin vulnerabilidades altas o críticas conocidas | 0 en `pnpm audit --prod` | CI |
| RNF-SEC-04 | Seguridad | Toda entrada externa se valida antes de usarse | Cobertura de los VOs ≥ 95 % | CI |
| RNF-MANT-01 | Mantenibilidad | Respeta las reglas de capas | 0 violaciones | ESLint boundaries |
| RNF-MANT-02 | Mantenibilidad | Cobertura mínima por capa | Ver [estrategia de pruebas](../06-calidad/estrategia-de-pruebas.md) | CI |
| RNF-USA-01 | Usabilidad (DX) | Lo exportado tiene TSDoc con ejemplo | 100 % | API Extractor (`ae-missing-release-tag`, lint TSDoc) |
| RNF-USA-02 | Usabilidad (DX) | Primer uso exitoso siguiendo solo el README | ≤ 5 min | prueba con 3 personas antes de la 1.0 |
| RNF-USA-03 | Usabilidad (DX) | Cada error tiene código estable y acción sugerida | 100 % del catálogo | revisión |
| RNF-A11Y-01 | Accesibilidad | ⏳ Solo si hay UI: WCAG 2.2 AA (como exige el design system) | 0 fallas de axe | pruebas de UI |
| RNF-LEG-01 | Cumplimiento | Licencias de dependencias compatibles con MIT | 0 incompatibles | CI |
| RNF-LEG-02 | Cumplimiento | ⏳ Datos personales: si el producto los toca, no salen del proceso del usuario | — | modelo de amenazas |

Disponibilidad y escalabilidad no aplican en el sentido de un servicio: el paquete corre en el
proceso de quien lo usa. Su equivalente es la compatibilidad (RNF-COMP) y el comportamiento con
entradas grandes (RNF-PERF-10).
