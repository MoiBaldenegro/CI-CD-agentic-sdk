# Documento de arquitectura (SAD) · arc42 + C4

- **Estado:** Borrador · secciones de base listas; ⏳ las del dominio llegan con la idea

## 1. Introducción y metas

- **Requisitos clave:** ⏳ los 3–5 RF más importantes del [SRS](../02-requisitos/srs.md).
- **Metas de calidad** (en orden):
  1. **Contrato estable** (RNF-USA, ADR-0009): nadie se rompe al actualizar una versión menor.
  2. **Seguridad de la cadena de suministro** (RNF-SEC, ADR-0007, ADR-0010).
  3. **Mantenibilidad** (RNF-MANT, ADR-0002).
  4. ⏳ Meta propia del dominio (por ejemplo, rendimiento).
- **Partes interesadas:** mantenedor, contribuidores externos, usuarios del paquete.

## 2. Restricciones

Ver SRS §2.4 (R-01…R-04) y los [ADRs](adr/README.md).

## 3. Contexto (C4 nivel 1)

```mermaid
flowchart LR
  dev([Desarrollador<br/>usuario del paquete])
  app[Su aplicación]
  pkg[[Gadget<br/>paquete npm]]
  npm[(Registro npm)]
  gh[(GitHub<br/>código, issues, CI)]
  ext[⏳ Sistemas externos<br/>que use el dominio]
  dev -- instala --> npm
  npm -- entrega --> pkg
  app -- llama a la API --> pkg
  pkg -. ⏳ .-> ext
  gh -- publica con provenance --> npm
  dev -- reporta issues --> gh
```

## 4. Estrategia de solución

| Meta | Enfoque |
| --- | --- |
| Contrato estable | Un punto de entrada, reporte de API verificado, SemVer + Changesets |
| Cadena de suministro | Cero dependencias, publicación solo desde CI con OIDC y provenance |
| Mantenibilidad | Hexagonal como 05/06: el dominio no sabe de E/S; adaptadores por puertos |

## 5. Vista de bloques (C4 niveles 2 y 3)

Contenedor único (la librería). Componentes:

```mermaid
flowchart TB
  subgraph pkg[Paquete publicado]
    idx[src/index.ts<br/>API pública]
    create[src/create-gadget.ts<br/>composición con adaptadores]
    cfg[src/config<br/>opciones → settings]
    subgraph infra[src/infrastructure]
      a1[⏳ adaptadores]
      noop[NoopLogger, SystemClock…]
    end
    subgraph lib[libs/gadget · núcleo]
      core[gadget-core.ts<br/>createCore]
      app[core/application<br/>casos de uso + servicios]
      dom[core/domain<br/>entidades, VOs, puertos, errores]
    end
  end
  idx --> create --> cfg
  create --> infra
  create --> core --> app --> dom
  infra -. implementa puertos de .-> dom
```

## 6. Vista de ejecución

⏳ Un diagrama de secuencia por caso de uso principal, en [diagramas](../04-diseno/diagramas.md).

## 7. Vista de despliegue

Se "despliega" como tarball en npm. Corre en ⏳ (Node / navegador, según ADR-0011) dentro del
proceso del usuario. Sin servidores propios.

## 8. Conceptos transversales

- **Errores:** jerarquía y códigos del [catálogo](../04-diseno/catalogo-de-errores.md).
- **Validación:** toda entrada pasa por un VO.
- **Tiempo y azar:** por puertos (`Clock`, `IdGenerator`) para pruebas deterministas.
- **Observabilidad:** ganchos opcionales ([observabilidad](../07-operacion/observabilidad.md)).
- **Inmutabilidad:** las entidades devuelven `Primitives` nuevas.

## 9. Decisiones

[Registro de ADRs](adr/README.md).

## 10. Escenarios de calidad

| ID | Estímulo | Respuesta esperada | Medida |
| --- | --- | --- | --- |
| QS-01 | Un contribuidor cambia un tipo exportado sin querer | CI falla en la etapa de contrato | 100 % de los casos |
| QS-02 | Alguien intenta publicar desde su máquina | No hay token; solo CI puede | 0 publicaciones fuera de CI |
| QS-03 | Llega una opción inválida | Error con código y acción sugerida, sin efectos parciales | 100 % del catálogo |
| QS-04 | ⏳ Entrada máxima del dominio | Degrada sin caerse | p95 ⏳ |

## 11. Riesgos y deuda técnica

| Riesgo | Mitigación |
| --- | --- |
| Más capas de las que una librería chica necesita | Señal de revisión en ADR-0002 |
| Fricción de Jest con ESM | Señal de revisión en ADR-0004 |
| ⏳ Riesgos del dominio | |

## 12. Glosario

[Glosario](../01-producto/glosario.md).
