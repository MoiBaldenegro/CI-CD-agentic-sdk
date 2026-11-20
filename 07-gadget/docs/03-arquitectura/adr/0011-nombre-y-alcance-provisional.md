# ADR-0011 · Nombre y entorno de ejecución provisionales

- **Estado:** Propuesto (se cierra cuando llegue la idea del producto)
- **Fecha:** 2026-11-20

## Contexto

La documentación se arma antes de conocer el producto. Hay decisiones que dependen de él y no se
deben adivinar:

1. **Nombre del paquete** en npm (disponibilidad, scope `@usuario/…` o sin scope) y de la carpeta.
2. **Entorno de ejecución:** solo Node, solo navegador, ambos, o un componente de UI.
3. **Si tiene CLI** (`bin`) además de la API programática.
4. **Si tiene UI**: en ese caso aplica el [design system MXVI](../../04-diseno/ui/design-system.md).

## Decisión (provisional)

- Carpeta `07-gadget/` y nombre de trabajo `gadget` hasta elegir el definitivo.
- Ninguna decisión de las cuatro de arriba se toma todavía; los documentos que dependen de ellas
  las marcan como **⏳ pendiente de la idea**.

## Consecuencias

- Al llegar la idea: elegir el nombre, verificar que esté libre en npm, renombrar la carpeta y
  aceptar este ADR (o reemplazarlo por uno con las cuatro decisiones).
