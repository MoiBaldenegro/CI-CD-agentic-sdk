# Fase 7 · Fin del desarrollo continuo

**Objetivo:** cuando el producto está listo para producción, salir del desarrollo eterno. A
partir de ahí solo se atienden issues nuevos, o el proyecto se detiene.

**Criterio de salida:** un proyecto en mantenimiento solo corre agentes al llegar un issue nuevo.

## Checklist production-ready

Con el backlog vacío en `building`, el orquestador abre "Revisar el producto y planear lo
siguiente" (`role:planner`). Si el planificador responde `productionReady: true`, la fábrica
verifica sola:

| Chequeo | Cómo |
| --- | --- |
| Tests en verde | La suite corrió en esa misma sesión y pasó |
| README con instrucciones | `README.md` con al menos 200 caracteres |
| Visión documentada | Existe `docs/vision.md` |
| Sin bugs ni p0 abiertos | Ningún issue abierto con `priority:p0` o `type:bug` |

- **Todo en verde:** fase `maintenance` y un comentario con el checklist.
- **Algo en rojo:** se abre un issue p0 "Cumplir el checklist production-ready" y el bucle sigue.

## Fases finales

| Fase | Qué corre | Cómo se entra o se sale |
| --- | --- | --- |
| `maintenance` | Solo issues que llegan: los abre una persona y el triaje los toma, o los creas desde el dashboard. No se abren issues solos; las sugerencias del agente quedan en el comentario. Nunca se despierta al planificador | Automático tras el checklist, o con el botón / `PATCH {phase:"maintenance"}`. "Volver a construcción" reanuda el desarrollo continuo |
| `stopped` | Nada (autopilot apagado; no se puede encender) | Botón "Detener" / `PATCH {phase:"stopped"}`. "Reactivar" regresa a `building` con autopilot |

## Prueba de salida — ✅ cumplida (2026-11-19)

- **Conversor de temperaturas:** con el backlog vacío, el planificador (#8) declaró `productionReady`.
  La fábrica comprobó el checklist ella misma (tests ✅, README de 1539 caracteres ✅, visión ✅, sin
  bugs ni p0 ✅), comentó el checklist y pasó el proyecto a `maintenance`.
- **fabrica-fase-2-demo** llegó igual a `maintenance` al cerrar #11.
- **En mantenimiento solo se atiende lo que llega:**
  - Ya no se despertó al planificador.
  - Se abrió a mano el #9, sin etiquetas, como lo haría una persona. El triaje lo tomó y una sesión
    de **OpenCode** lo resolvió (24/24 tests ✅, push `0c025af`) y lo cerró sin abrir issues de
    seguimiento. El proyecto siguió en `maintenance`.
- **Pausa por la ventana:** en ese momento la ventana de 5 h de Claude estaba al 90 % y la fábrica
  había pausado sola los proyectos con Claude Code. El conversor se pasó a OpenCode con
  `PATCH {agent:"opencode"}` y siguió trabajando.

### Defecto encontrado y corregido

`.factory/project.yml` se escribía solo al preparar una sesión, así que el repo seguía diciendo
`phase: building` después de pasar a mantenimiento (y en mantenimiento puede no haber otra corrida).
Si alguien adoptaba de nuevo el repo, habría vuelto a construir.

**Arreglo:** `RunExecutionService.recordPhase` publica un commit `chore(factory): fase <fase>` cada vez
que la fase cambia, sea automático (`ConcludeIssueRun`) o manual (`UpdateProject`). Si hay una corrida
en curso no hace nada: su propio commit ya lleva el archivo. Lo cubre `factory-loop.spec.ts`.
