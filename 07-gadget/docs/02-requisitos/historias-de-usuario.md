# Historias de usuario

- **Estado:** Borrador · ⏳ se escriben a partir del PRD

## Formato

```gherkin
# HU-XX · Título corto
# Como <rol>, quiero <capacidad>, para <beneficio>.
# Prioridad: Must | Should | Could   ·   RF: RF-XX   ·   RN: RN-XX   ·   Estimación: S | M | L

Característica: <capacidad>

  Antecedentes:
    Dado que tengo el paquete instalado en un proyecto <ESM|CJS>

  Escenario: CA-1 · <camino feliz>
    Dado <estado inicial>
    Cuando <acción del usuario>
    Entonces <resultado observable>

  Escenario: CA-2 · <entrada inválida>
    Dado …
    Cuando …
    Entonces se lanza un error con código "GADGET_…"
    Y el mensaje indica cómo corregirlo
```

## Reglas para escribirlas

- **INVEST:** independientes, negociables, valiosas, estimables, pequeñas y verificables.
- Cada historia tiene al menos un escenario de error, además del camino feliz.
- Los criterios describen comportamiento observable desde la API, no la implementación.
- Cada escenario se convierte en una prueba con el mismo ID (`HU-03 · CA-2`).
- Los términos salen del [glosario](../01-producto/glosario.md).

## Historias

⏳
