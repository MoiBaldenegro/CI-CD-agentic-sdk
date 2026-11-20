# Fase 6 · Multi-proyecto

**Objetivo:** varias líneas avanzando a la vez sin pisarse ni agotar la suscripción.

**Criterio de salida (plan):** 3 proyectos avanzan 24 h seguidas sin choques.

## Qué lo garantiza

| Mecanismo | Dónde |
| --- | --- |
| Una corrida a la vez por proyecto (memoria + base; 409 si chocan) | `RunsService.launch` |
| Tope global de corridas simultáneas (`MAX_CONCURRENT_RUNS`) | `OrchestratorService.tickProject` |
| Reparto justo: en cada vuelta va primero el proyecto que lleva más tiempo sin correr | `OrchestratorService.tick` |
| Pausa por la ventana de 5 h de Claude, solo para proyectos con Claude Code (OpenCode sigue) | `rateLimitPause` + `agentFor` |
| Tope de corridas por día y proyecto, tope de issues abiertos | config |
| Pausa automática tras `MAX_IDLE_RUNS` corridas sin cambios (posible bucle) | `idleGuard` |
| Cada proyecto en su propio clon dentro de `work-directory/<slug>` | `GitWorkspace.sync` |
| Las corridas en curso al reiniciar quedan `interrupted` y sus issues vuelven a `ready` | `onModuleInit` + recuperación |

**Decisión:** no se usa BullMQ ni Redis. Con una sola máquina y pocas líneas, el bucle en
proceso más Postgres basta, y el estado verdadero vive en GitHub. Si un día se reparten
corridas entre varias máquinas, se agrega una cola.

## Prueba de salida

_Resultados abajo._
