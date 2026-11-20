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

## Prueba larga — ✅ dada por cumplida (2026-11-20)

Del 2026-11-20 03:47 UTC al 18:25 UTC (**14 h 37 min**) con `MAX_CONCURRENT_RUNS=3` y cuatro líneas
con autopilot: `api-de-notas`, `validadores-mx`, `lista-de-tareas-cli` y, desde las 16:53 UTC,
`article-voice`, un proyecto existente que la fábrica adoptó.

| Resultado | Corridas |
| --- | --- |
| Terminadas con el issue resuelto (`done`) | 41 |
| Pausadas pidiendo a una persona (`needs-human`) | 2 |
| Proveedor sin respuesta (`agent-unavailable`, caída de OpenCode) | 13 |
| Interrumpidas por reinicios del servidor (sus issues volvieron a `ready`) | 4 |

- **Choques:** 0 corridas solapadas del mismo proyecto.
- **Simultaneidad:** hasta 3 corridas a la vez, el tope configurado.
- **Pausa por ventana:** se activó varias veces. Solo frenó a las líneas con Claude Code; las de OpenCode siguieron.
- **Corridas colgadas:** ninguna al cortar.

La prueba se cortó porque el servidor corría como proceso de fondo de una sesión de Claude Code, y
esa sesión lo cerró cuando el equipo se quedó sin memoria. No fue un fallo de la fábrica. Por
decisión del responsable del proyecto, las 14,5 h con 0 choques se dan por suficientes y la fase se
cierra sin repetir las 24 h.

### Lo que la prueba destapó y se corrigió

1. **Los agentes de Claude Code casi no podían ejecutar comandos.** Solo tenían permitidos `npm`,
   `pnpm`, `npx`, `node`, `ls`, `mkdir` y git de lectura. Sin humano que aprobara, se les negaban
   `python`, PowerShell y los comandos encadenados (`cd x && …`), así que no podían descargar,
   medir ni correr sus propias pruebas. Ahora tienen shell completo (Bash y PowerShell) y acceso
   web. Siguen prohibidos git commit/push/ramas, `gh` y los borrados recursivos de la raíz
   (`src/global/agent.config.ts`). Se comprobó con el CLI real.
2. **Pedían ayuda humana para cosas que podían hacer solos**, como descargar pesos públicos. La
   regla común de los roles ahora dice que lo que se puede conseguir sin una persona lo consigue el
   agente, y que `needs-human` es solo para lo que de verdad requiere a alguien
   (`IssueAgentProtocol.ts`).
3. **El contador «Te necesitan» del dashboard podía quedarse en 0** con un issue pausado. Dos
   peticiones a `/inbox` se cruzaban y la más vieja pisaba a la nueva. Ahora solo cuenta la
   respuesta de la petición más reciente (`dashboard.page.ts`).

4. **La fábrica no veía el CI de GitHub.** Verifica en esta máquina (Node 26), pero el CI de
   article-voice corre con Node 20 y estuvo en rojo desde #9 sin que nadie lo notara. Ahora, en
   cada vuelta (como mucho cada 5 min por proyecto), `WatchContinuousIntegrationUseCase` revisa la
   última ejecución de cada workflow en la rama base. Si alguna falló, abre un issue p0 con el
   log del fallo, uno solo por workflow mientras siga abierto. Puerto `ContinuousIntegration`,
   adaptador `GhCliContinuousIntegration`.

### Pendiente para operar sin supervisión

- Arrancar el servidor como servicio propio (o en una terminal aparte), no como proceso de una
  sesión de agente.
- Las tareas pesadas (modelos de cientos de MB, navegadores) piden memoria: con ellas conviene
  `MAX_CONCURRENT_RUNS=2`.
- Con shell completo, el límite real es la lista de prohibidos. El siguiente paso de aislamiento
  sería correr cada agente en un contenedor.
