# Presupuestos de rendimiento y pruebas de carga

- **Estado:** Borrador · base aprobada; ⏳ los umbrales de dominio llegan con la idea

## Presupuestos que aplican a cualquier librería

| ID | Métrica | Presupuesto | Cómo se mide | Falla CI |
| --- | --- | --- | --- | --- |
| RNF-PERF-01 | Tamaño publicado de `dist/index.js` minificado + gzip | ≤ 10 kB (ajustable por ADR) | size-limit | Sí |
| RNF-PERF-02 | Tamaño del tarball (`pnpm pack`) | ≤ 100 kB | script de CI | Sí |
| RNF-PERF-03 | Tiempo de importar el paquete (`import()` en frío) | ≤ 20 ms en el runner de CI | benchmark con `performance.now()`, mediana de 20 | Aviso |
| RNF-PERF-04 | Tree-shaking | Importar una sola función no arrastra el resto | size-limit con `import { x }` | Sí |
| RNF-PERF-05 | Sin trabajo al importar | 0 E/S y 0 timers al importar | prueba de paquete | Sí |

## Benchmarks del dominio

⏳ Al definir el producto se fijan, por operación principal:

- latencia p50/p95/p99 con una entrada típica y una grande;
- memoria pico;
- comportamiento con la entrada máxima soportada (degradación, no caída).

Herramienta: **tinybench** (dev dependency), en `bench/`, con resultados guardados por versión
para detectar regresiones mayores al 10 %.

## Pruebas de carga

Una librería no recibe tráfico propio; la "carga" es el uso intensivo dentro del proceso del
usuario. Si el producto hace E/S (red, disco), se agrega una prueba de concurrencia con N
operaciones simultáneas contra un servidor local y se documenta el límite recomendado.
