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

## Prueba de salida

_Resultados abajo._
