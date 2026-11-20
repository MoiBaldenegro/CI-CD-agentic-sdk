# Fase 6 · Multi-proyecto

**Objetivo:** varias líneas avanzando a la vez sin pisarse ni agotar la suscripción.

**Criterio de salida (plan):** 3 proyectos avanzan 24 h seguidas sin choques.

## Qué lo garantiza

| Mecanismo | Dónde |
| --- | --- |
| Una corrida a la vez por proyecto (memoria + base; 409 si chocan) | `RunExecutionService.launch` |
| Tope global de corridas simultáneas (`MAX_CONCURRENT_RUNS`) | `RunOrchestratorTickUseCase` |
| Reparto justo: en cada vuelta va primero el proyecto que lleva más tiempo sin correr | `RunOrchestratorTickUseCase.execute` |
| Pausa por la ventana de 5 h de Claude, solo para proyectos con Claude Code (OpenCode sigue) | `GetRateLimitPauseUseCase` + `RunExecutionService.agentFor` |
| Tope de corridas por día y proyecto, tope de issues abiertos | config |
| Pausa automática tras `MAX_IDLE_RUNS` corridas sin cambios (posible bucle) | `ConcludeIssueRunUseCase` |
| Cada proyecto en su propio clon dentro de `work-directory/<slug>` | `GhCliRepositoryHost.sync` |
| Las corridas en curso al reiniciar quedan `interrupted` y sus issues vuelven a `ready` | `OrchestratorScheduler` → `InterruptStaleRunsUseCase` |

**Decisión:** no se usa BullMQ ni Redis. Con una sola máquina y pocas líneas, el bucle en
proceso más Postgres basta, y el estado verdadero vive en GitHub. Si un día se reparten
corridas entre varias máquinas, se agrega una cola.

## Prueba de salida — ✅ parcial (2026-11-19)

Con `MAX_CONCURRENT_RUNS=2` y dos líneas con autopilot:

- `fabrica-fase-2-demo` (fase `building`, backlog vacío) despertó al planificador (#8), que abrió #9 y #10.
- `conversor-de-temperaturas`, recién creado desde una idea, corrió su descubrimiento.
- A las 21:15:36 empezó la sesión del conversor (#1) y a las 21:15:44 la de la demo (#9): **dos
  sesiones de Claude Code en paralelo**, cada una en su clon, sin choques. Ambas publicaron en su
  `main` y cerraron sus issues.
- El dashboard (`/state`) mostró las corridas activas de ambos proyectos y `/events` emitió los
  eventos intercalados.

El criterio del plan (3 proyectos durante 24 h) no se corrió completo: consumiría horas de la
suscripción. Lo que sí está probado es el mecanismo (concurrencia, una corrida por proyecto,
reparto justo y pausa por ventana); los dos últimos también están en `factory-loop.spec.ts`.
