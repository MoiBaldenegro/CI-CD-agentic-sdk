# Arquitectura

La fábrica es un monolito NestJS con arquitectura hexagonal (puertos y adaptadores) y un núcleo de dominio independiente de infraestructura. Todo el estado de ejecución cabe en un proceso; no hay colas externas ni workers separados.

## C4 nivel 1 — Contexto

```mermaid
flowchart TB
  P[Persona<br/>navegador o curl] -->|HTTP + SSE| F[Fábrica agéntica<br/>NestJS :3010]
  F -->|gh CLI: issues, commits, PRs, workflows| GH[GitHub]
  F -->|SQL| PG[(Postgres :5433)]
  F -->|spawn| CLI[Claude Code / OpenCode CLI]
  CLI -->|lee y edita archivos| FS[work-directory/]
  CLI -->|usa suscripción o proveedor| LLM[Proveedor del modelo]
  GH -->|CI y eventos| F
```

La fábrica solo habla con el exterior a través de `gh` y de los binarios `claude`/`opencode`. No usa SDKs propietarios ni claves de API de modelos: reutiliza la sesión ya autenticada de esas herramientas.

## C4 nivel 2 — Contenedores

| Contenedor | Tecnología | Responsabilidad |
| --- | --- | --- |
| Proceso de la fábrica | NestJS + TypeScript | API, dashboard, orquestador, lanzamiento de agentes, verificación y publicación. |
| Postgres | PostgreSQL 18 (Docker) | Proyectos, corridas y eventos. |
| `work-directory/` | Sistema de archivos | Copia de cada repositorio, archivos `.factory/` y secretos `.env`. |
| GitHub | Servicio externo | Issues, etiquetas, comentarios, ramas, commits y CI. |
| CLI de agente | Proceso hijo | Ejecuta el trabajo real de edición de código. |

Postgres es el driver por defecto. Con `PERSISTENCE=memory` la fábrica arranca sin base de datos y pierde el historial al reiniciar; útil para pruebas, no para operar.

## C4 nivel 3 — Componentes

```mermaid
flowchart TB
  subgraph Entrada
    C[Controladores HTTP]
    S[OrchestratorScheduler]
  end

  subgraph Aplicación
    UC[Casos de uso]
    AS[Servicios de aplicación]
  end

  subgraph Dominio
    ENT[Entidades y Value Objects]
    DS[Servicios de dominio]
    PORTS[Puertos de salida]
  end

  subgraph Infraestructura
    GH[Adaptadores GitHub]
    AG[Adaptadores de agente]
    WS[Workspace y verificador]
    DB[Repositorios TypeORM / memoria]
    EV[Bus de eventos y stream]
  end

  C --> AS
  S --> UC
  AS --> UC
  UC --> ENT
  UC --> DS
  DS --> PORTS
  PORTS -.implementados por.-> GH
  PORTS -.implementados por.-> AG
  PORTS -.implementados por.-> WS
  PORTS -.implementados por.-> DB
  PORTS -.implementados por.-> EV
```

Las dependencias apuntan hacia dentro: el dominio declara interfaces (puertos) y la infraestructura las implementa. El núcleo no importa NestJS, TypeORM ni `gh`.

### Puertos y adaptadores

| Puerto (token) | Adaptador real | Adaptador de prueba |
| --- | --- | --- |
| `PROJECT_REPOSITORY` | `TypeOrmProjectRepository` | `InMemoryProjectRepository` |
| `RUN_REPOSITORY` | `TypeOrmRunRepository` | `InMemoryRunRepository` |
| `AGENT_GATEWAY` | `CliAgentGateway` | dobles en tests |
| `ISSUE_TRACKER` | `GhCliIssueTracker` | dobles en tests |
| `CONTINUOUS_INTEGRATION` | `GhCliContinuousIntegration` | dobles en tests |
| `REPOSITORY_HOST` | `GhCliRepositoryHost` | dobles en tests |
| `PROJECT_WORKSPACE` | `FsProjectWorkspace` | dobles en tests |
| `PROJECT_VERIFIER` | `NpmProjectVerifier` | dobles en tests |
| `FACTORY_EVENT_PUBLISHER` | `InMemoryFactoryEventBus` | — |
| `RUN_EVENT_STREAM` | `InMemoryRunEventStream` | — |
| `FACTORY_SETTINGS` | `resolveFactorySettings()` | — |

`InfrastructureModule` decide en tiempo de arranque qué repositorio montar según `PERSISTENCE`. El resto de adaptadores se instancia siempre.

## Cableado de módulos

```mermaid
flowchart TB
  APP[AppModule] --> G[GlobalModule]
  APP --> F[FactoryModule]
  G --> CFG[ConfigModule]
  G -->|si PERSISTENCE=postgres| DBM[DatabaseModule]
  DBM --> PG[(Postgres)]
  F --> CTL[FactoryController<br/>ProjectsController<br/>RunsController]
  F --> SCH[OrchestratorScheduler]
  F --> CORE[CoreModule]
  CORE --> INF[InfrastructureModule]
  CORE --> FCC[FactoryCoreModule<br/>casos de uso y servicios]
  INF --> FCC
```

`CoreModule` construye `FactoryCoreModule` con una fábrica que recibe **todos** los puertos por inyección. Así el núcleo se puede probar sin NestJS y la infraestructura se cambia sin tocar casos de uso.

## Estructura del directorio

```
06-agentic-factory/
├── src/
│   ├── main.ts                     # bootstrap y aviso de seguridad
│   ├── app.module.ts               # raíz NestJS
│   ├── global/                     # configuración y base de datos
│   │   ├── factory.config.ts       # orquestador (env)
│   │   ├── agent.config.ts         # CLIs, rutas y timeouts
│   │   ├── persistence.config.ts   # postgres | memory
│   │   └── database/
│   ├── modules/bounded/factory/
│   │   ├── controllers/            # HTTP, DTOs y dashboard
│   │   ├── core/                   # CoreModule
│   │   └── infrastructure/         # adaptadores concretos
│   │       ├── agents/             # Claude Code, OpenCode, runner
│   │       ├── github/             # gh: issues, repo, CI, secretos
│   │       ├── workspace/          # sandbox y verificación
│   │       ├── persistence/        # TypeORM e in-memory
│   │       ├── events/             # bus y stream SSE
│   │       └── orchestrator/       # scheduler del bucle
│   └── shared/                     # guard de API key y filtro de errores
├── libs/factory/src/core/
│   ├── domain/                     # entidades, VOs, servicios y puertos
│   └── application/                # casos de uso y servicios de aplicación
└── libs/persistence/               # módulo Postgres reutilizable
```

## El núcleo de dominio

| Pieza | Archivo | Responsabilidad |
| --- | --- | --- |
| `Project` | `domain/Project.entity.ts` | Configuración, fase, autopilot y transiciones válidas. |
| `Run` | `domain/Run.entity.ts` | Estado de una ejecución y su resultado. |
| `Issue` | `domain/Issue.entity.ts` | Vista de un issue de GitHub con etiquetas y rol. |
| `ProjectPhase` | `value-objects/project/ProjectPhase.vo.ts` | Máquina de fases. |
| `IssueStatus` / `IssueRole` | `value-objects/issue/` | Estados y roles del backlog. |
| `RunStatus` / `RunOutcome` | `value-objects/run/` | Estado técnico y resultado de negocio. |
| `RunExecutionService` | `domain/services/RunExecutionService.ts` | Pipeline completo: preparar, ejecutar, verificar, publicar, cerrar. |
| `IssueAgentProtocol` | `domain/services/IssueAgentProtocol.ts` | Prompt por rol y parseo de `result.json`. |
| `IssueBacklogProtocol` | `domain/services/IssueBacklogProtocol.ts` | Etiquetas, selección de issues y planificación. |
| `SessionMemoryProtocol` | `domain/services/SessionMemoryProtocol.ts` | Archivos `.factory/` y prompt de sistema. |
| `ProductionReadiness` | `domain/services/ProductionReadiness.ts` | Checklist para pasar a `maintenance`. |

## El pipeline de una corrida

`RunExecutionService` es el corazón. Toda corrida pasa por las mismas etapas:

```mermaid
sequenceDiagram
  participant O as Orquestador
  participant R as RunExecutionService
  participant W as Workspace
  participant A as Agente CLI
  participant V as Verificador
  participant G as GitHub
  participant DB as Postgres

  O->>R: launch(project, issue)
  R->>DB: crear run (running)
  R->>W: prepare + clearResult
  R->>A: runSession(prompt, systemPrompt)
  A-->>R: eventos (texto, tools, resultado)
  R->>W: leer result.json
  R->>V: verify() si el agente terminó bien
  V-->>R: ok / fallo
  R->>G: publish (commit, escaneo, push)
  G-->>R: commit SHA, autores ajenos, secretos
  R->>DB: cerrar run + eventos
  R-->>O: finished
  O->>G: comentar y cerrar o devolver el issue
```

1. **Preparar:** resolver la carpeta dentro de `work-directory`, sincronizar el repo, guardar el SHA inicial y limpiar `result.json` previo.
2. **Ejecutar:** lanzar la sesión con timeout global y timeout de inactividad; emitir eventos normalizados.
3. **Verificar:** si el agente terminó bien, correr la suite de tests del proyecto con los secretos del `.env`.
4. **Publicar:** hacer commit, fusionar a la rama base si hace falta, escanear el diff por secretos, detectar autores ajenos y hacer push.
5. **Cerrar:** persistir estado, coste, SHA y outcome; emitir `run.finished`.

Un fallo en una etapa no lanza una excepción hacia el orquestador: se traduce en un *outcome* que `ConcludeIssueRun` interpreta.

## El bucle del orquestador

`OrchestratorScheduler` dispara un tick cada `POLL_INTERVAL_MS` (60 s por defecto), con el primero a los 2 s. Al arrancar, antes del primer tick, marca las corridas `running` de un arranque anterior como `interrupted`.

Cada tick (`RunOrchestratorTick`) hace, en orden:

1. Si ya hay un tick en curso, sale (guard de concurrencia).
2. Calcula la pausa por cuota de Claude.
3. Ordena los proyectos en autopilot por *más tiempo sin correr* (fairness).
4. Por proyecto: etiquetas, issues abiertos, recuperación de `in-progress`, issues respondidos, triage automático, vigilancia de CI y selección del siguiente issue.
5. Si hay hueco, lanza **una** corrida y encadena `ConcludeIssueRun` al terminar.

Antes de lanzar se evalúan `MAX_CONCURRENT_RUNS`, la cuota diaria y el cooldown del agente; `MAX_OPEN_ISSUES` limita los seguimientos que se crean al cerrar un issue. El detalle está en [Ciclo de vida](03-ciclo-de-vida.md).

## Persistencia

TypeORM con `synchronize` activo por defecto (`DB_SYNCHRONIZE=true`). Tres tablas: `projects`, `runs` y `run_events`. La relación `runs.project_id → projects.id` y `run_events.run_id → runs.id` usan `ON DELETE CASCADE`. El esquema completo está en [Modelo de datos](../referencia/modelo-de-datos.md).

## Decisiones de diseño relevantes

- **Sin colas externas.** El estado vive en Postgres y GitHub; un solo proceso basta y evita Redis/BullMQ.
- **Un agente por proyecto a la vez.** Simplifica el workspace y evita carreras sobre el mismo repo.
- **Sesiones efímeras.** Cada corrida arranca limpia; la continuidad se logra con `.factory/memory.md` y `.factory/handoff.md`.
- **GitHub como fuente de verdad.** Los issues y etiquetas son el backlog; no hay base de datos de tareas paralela.
- **Verificación determinista antes de publicar.** El agente no decide si los tests pasan: los corre la fábrica.
- **Puertos y adaptadores.** Permite probar el dominio con dobles y cambiar `gh` o el CLI sin tocar reglas.
