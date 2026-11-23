# Glosario

Términos que aparecen en la documentación y en el código, con su significado en la fábrica.

## A

**Agente** — Sesión efímera de Claude Code u OpenCode lanzada por la fábrica para ejecutar un issue. No es un proceso persistente ni un chat: nace, trabaja y muere.

**Autopilot** — Modo en el que el orquestador toma issues `factory:ready` sin intervención. Requiere repositorio; se apaga al poner la fase `stopped`.

## B

**Backlog** — Conjunto de issues abiertos de un proyecto. La fábrica lo lee de GitHub, no de una base de datos.

**Bandeja («te necesitan»)** — Lista de issues en `needs-human`, `review` o `blocked` de todos los proyectos, donde una persona responde o cierra.

**Bloqueado (`factory:blocked`)** — El agente no puede avanzar sin una decisión o dependencia. Espera a una persona.

## C

**CI (integración continua)** — Workflows de GitHub sobre la rama base. La fábrica los vigila cada 5 minutos y abre un `p0` si fallan.

**Constructor** — Rol por defecto de un issue (sin `role:*`). Implementa el trabajo. Puede proponer hasta 3 issues de seguimiento.

**Corrida (`run`)** — Una ejecución concreta de un agente. Tiene estado técnico (`running`, `succeeded`, `failed`, `interrupted`), coste, eventos y un *outcome* de negocio.

**Cuota diaria** — Número máximo de corridas por proyecto y día (`MAX_RUNS_PER_PROJECT_PER_DAY`, 20 por defecto). Cuenta corridas, no tokens.

## D

**Descubrimiento (`discovery`)** — Fase y rol en la que un agente entiende el problema y define el producto. Al terminar, el proyecto pasa a `planning`.

**Directorio (`directory`)** — Ruta relativa del proyecto dentro de `work-directory/`. Debe quedar dentro de la raíz; el sandbox rechaza lo demás.

## E

**Evento (`run_event`)** — Unidad del historial de una corrida: texto, herramienta, uso, rate limit, verificación, publicación, error o resultado. Se persiste con un `seq` incremental.

## F

**Fábrica** — El servicio descrito en `06-agentic-factory`: API, dashboard, orquestador, verificación y publicación.

**Fase** — Estado del proyecto: `discovery`, `planning`, `building`, `maintenance` o `stopped`.

**`factory:*`** — Prefijo de las etiquetas de estado que la fábrica usa en GitHub.

**`FACTORY_MARKER`** — Marcador `<!-- agentic-factory -->` que identifica un comentario escrito por la fábrica.

## H

**Handoff** — Archivo `.factory/handoff.md` donde el agente deja el estado de la última corrida y qué sigue. Es la memoria de corto plazo entre sesiones.

## I

**Issue** — Unidad de trabajo en GitHub. La fábrica lo selecciona por etiqueta, lo comenta y lo cierra.

## M

**Maintenance** — Fase de solo mantenimiento: no se generan planes nuevos; se atienden issues y CI.

**Memoria** — Archivo `.factory/memory.md` con decisiones, convenciones y aprendizajes duraderos del proyecto.

## O

**Orquestador** — Componente que decide qué proyecto e issue se ejecutan en cada tick y aplica los límites (concurrencia, cuota, pausas).

**Outcome** — Resultado de negocio de una corrida: `done`, `needs-human`, `blocked`, `failed`, `no-result`, `tests-failed`, `foreign-author`, `secrets`, `agent-unavailable`.

## P

**Planificador (`planner`)** — Rol que descompone el plan en issues, revisa el producto y decide si es producción. Puede proponer hasta 10 issues.

**Producción (`productionReady`)** — El planner declara que el producto cumple el checklist; la fábrica lo verifica antes de pasar a `maintenance`.

**Publicar** — Hacer commit, escanear secretos, detectar autores ajenos y hacer push. Lo hace la fábrica, nunca el agente.

## R

**Reintento** — Volver un issue a `ready` tras un fallo recuperable (`failed`, `no-result`, `tests-failed`). Máximo `MAX_ATTEMPTS`.

**`result.json`** — Contrato de salida del agente en `.factory/outbox/result.json`. La fábrica lo lee y lo borra.

**Rol (`role:*`)** — `constructor` (sin etiqueta), `discovery` o `planner`. Determina el prompt y cuántos seguimientos se aceptan.

## S

**Sandbox** — Restricción de rutas a `work-directory/`. `resolveInside` rechaza rutas que salen de la raíz.

**Secreto** — Variable del `.env` del proyecto. Se inyecta al verificar y se compara contra el diff; nunca se devuelve por la API.

**Slug** — Identificador de un proyecto: minúsculas y guiones. Se usa en la URL y como carpeta.

**SSE** — Server-Sent Events. Se usa en `GET /events` y `GET /runs/:id/stream`.

## T

**Tick** — Una vuelta del orquestador. Corre cada `POLL_INTERVAL_MS` (60 s) y se puede forzar con `POST /orchestrator/tick`.

**Triage** — Poner `factory:ready` a un issue abierto sin etiqueta de estado. Se controla con `AUTO_TRIAGE`.

## V

**Verificación** — Ejecución determinista de la suite de tests antes de publicar. Solo soporta proyectos Node (npm/pnpm).

## W

**`work-directory/`** — Raíz única donde la fábrica permite trabajar a los agentes. Se calcula como `<cwd>/work-directory`.

**Workspace** — Copia local de un proyecto dentro de `work-directory/`, con sus archivos `.factory/` y su `.env`.

## Términos del código que conviene ubicar

| Término | Dónde |
| --- | --- |
| `RunExecutionService` | `libs/factory/src/core/domain/services/` |
| `RunOrchestratorTick` | `libs/factory/src/core/application/use-cases/orchestrator/` |
| `ConcludeIssueRun` | idem |
| `IssueAgentProtocol` | `libs/factory/src/core/domain/services/` |
| `IssueBacklogProtocol` | idem |
| `SessionMemoryProtocol` | idem |
| `FsProjectWorkspace` | `src/modules/bounded/factory/infrastructure/workspace/` |
| `CliAgentGateway` | `src/modules/bounded/factory/infrastructure/agents/` |
| `GhCliRepositoryHost` | `src/modules/bounded/factory/infrastructure/github/` |
