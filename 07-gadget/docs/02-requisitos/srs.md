# SRS · Especificación de requisitos de software

- **Estado:** Borrador · ⏳ los RF llegan con la idea
- **Estándar:** estructura según ISO/IEC/IEEE 29148:2018 (sucesor de IEEE 830)

## 1. Introducción

### 1.1 Propósito
⏳ Qué sistema especifica este documento y para quién.

### 1.2 Alcance
⏳ Nombre del producto, qué hará y qué no (enlaza la [visión](../01-producto/vision.md)).

### 1.3 Definiciones
Ver [glosario](../01-producto/glosario.md).

### 1.4 Referencias
[PRD](../01-producto/prd.md), [ADRs](../03-arquitectura/adr/README.md), [contrato](../04-diseno/contrato-api-publica.md).

## 2. Descripción general

### 2.1 Perspectiva del producto
Librería distribuida en npm que se ejecuta dentro del proceso de quien la usa. ⏳ Entorno: ver
[ADR-0011](../03-arquitectura/adr/0011-nombre-y-alcance-provisional.md).

### 2.2 Funciones del producto
⏳ Resumen de las funcionalidades del PRD.

### 2.3 Usuarios
⏳ Desde la visión.

### 2.4 Restricciones (ya fijas)
- R-01 · TypeScript, publicado como ESM + CJS con tipos ([ADR-0003](../03-arquitectura/adr/0003-typescript-estricto-y-build-dual.md)).
- R-02 · Sin dependencias de runtime ([ADR-0010](../03-arquitectura/adr/0010-cero-dependencias-de-runtime.md)).
- R-03 · Licencia MIT ([ADR-0006](../03-arquitectura/adr/0006-licencia-mit.md)).
- R-04 · Arquitectura hexagonal de 05/06 ([ADR-0002](../03-arquitectura/adr/0002-arquitectura-hexagonal-como-05-y-06.md)).

### 2.5 Supuestos y dependencias
⏳

## 3. Requisitos específicos

### 3.1 Requisitos funcionales

Formato: cada requisito es **atómico, verificable y trazable**. Se usa "debe" para obligatorio.

| ID | Requisito | Prioridad | Origen | Verificación | Historias |
| --- | --- | --- | --- | --- | --- |
| RF-01 | ⏳ El sistema debe … | Must | F-01 | Prueba automatizada | HU-01 |

### 3.2 Interfaces externas
- **API programática:** ver [contrato de la API pública](../04-diseno/contrato-api-publica.md).
- **CLI:** ⏳ solo si aplica.
- **Interfaces de software / hardware:** ⏳

### 3.3 Requisitos no funcionales
Ver [requisitos no funcionales](requisitos-no-funcionales.md).

### 3.4 Reglas de negocio
Ver [reglas de negocio](reglas-de-negocio.md).

## 4. Trazabilidad

| Funcionalidad (PRD) | RF | Historias | Casos de uso | Pruebas (CP) |
| --- | --- | --- | --- | --- |
| ⏳ | | | | |
