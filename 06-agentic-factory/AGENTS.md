## REGLAS NO NEGOCIABLES

Todo agente debe crear su proyecto dentro de ./work-directory que estrictamente prohibido trabajar fuera.

## Memoria

Las sesiones de agente son efímeras: cada tarea abre una sesión nueva que muere al terminar.
Lo único que sobrevive entre sesiones son los archivos del proyecto:

- `.factory/memory.md`: decisiones, convenciones y aprendizajes duraderos.
- `.factory/handoff.md`: estado en que quedó la última corrida y qué sigue.
- `docs/`: visión, arquitectura y backlog del producto.
