# Modelo de amenazas (STRIDE) y requisitos de seguridad

- **Estado:** Borrador · cadena de suministro aprobada; ⏳ amenazas del dominio con la idea

## Activos

| Activo | Por qué importa |
| --- | --- |
| El paquete publicado en npm | Se ejecuta con los permisos de cada proyecto que lo instala |
| La cuenta de npm y la configuración de Trusted Publishing | Quien la controle publica código en todos esos proyectos |
| El repo y el pipeline de GitHub | Origen de lo que se publica |
| ⏳ Datos que procese el producto | |

## Fronteras de confianza

```mermaid
flowchart LR
  subgraph user[Proceso del usuario · confía en el paquete]
    app[App] --> pkg[Paquete]
  end
  input[Entradas al paquete<br/>⏳ archivos, red, texto] -->|NO confiable| pkg
  subgraph supply[Cadena de suministro]
    contrib[Contribuidores / PRs] --> gh[GitHub] --> ci[CI] --> npm[npm]
  end
  npm --> pkg
```

## Amenazas de la cadena de suministro (no dependen del producto)

| # | STRIDE | Amenaza | Mitigación | Requisito |
| --- | --- | --- | --- | --- |
| T-01 | Spoofing | Alguien publica una versión haciéndose pasar por el proyecto | Trusted Publishing (OIDC) + provenance; 2FA en npm; sin tokens | RNF-SEC-02, ADR-0007 |
| T-02 | Tampering | Dependencia comprometida entra en el paquete | Cero dependencias de runtime; lockfile congelado; Dependabot; revisión de `devDependencies` | RNF-SEC-01, ADR-0010 |
| T-03 | Tampering | Una acción de GitHub comprometida altera el build | Acciones fijadas por SHA; permisos mínimos por job | [CI/CD](../07-operacion/ci-cd.md) |
| T-04 | Tampering | PR malicioso esconde código en la publicación | Revisión obligatoria; `files` explícito en `package.json`; publint; la prueba de paquete inspecciona el tarball | ADR-0009 |
| T-05 | Repudiation | No se puede probar de dónde salió una versión | Provenance enlaza cada versión con su commit y su ejecución de CI | RNF-SEC-02 |
| T-06 | Info disclosure | Secretos o archivos internos se publican en el tarball | `files` explícito; prueba que lista el contenido del tarball | RNF-PERF-02 |
| T-07 | DoS | Typosquatting: paquetes con nombre parecido | Reservar variantes obvias del nombre al publicar; documentar el nombre correcto | ADR-0011 |
| T-08 | Elevation | Script de instalación ejecuta código en la máquina del usuario | Sin `postinstall` ni scripts de ciclo de vida publicados | ADR-0010 |

## Amenazas del dominio

⏳ Se analizan sobre el diagrama de flujo de datos del producto, componente por componente:

| # | STRIDE | Componente | Amenaza | Mitigación | Requisito |
| --- | --- | --- | --- | --- | --- |
| | | | | | |

Preguntas guía para entradas no confiables: ¿puede una entrada causar ReDoS, recursión profunda,
consumo de memoria sin límite, path traversal, prototype pollution (`__proto__`, `constructor`) o
inyección (si se arman comandos, HTML o consultas)?

## Requisitos de seguridad (base)

- SEC-01 · Toda entrada externa pasa por un VO con límites explícitos de tamaño.
- SEC-02 · Ningún objeto de entrada se fusiona con `Object.assign`/spread sobre objetos con prototipo sin filtrar claves peligrosas.
- SEC-03 · Ninguna regex de validación es vulnerable a backtracking catastrófico (lint `regexp/no-super-linear-backtracking`).
- SEC-04 · Los errores no incluyen el contenido de las entradas, solo su forma (tipo, longitud).
- SEC-05 · Política de divulgación responsable en [SECURITY.md](../../SECURITY.md).
