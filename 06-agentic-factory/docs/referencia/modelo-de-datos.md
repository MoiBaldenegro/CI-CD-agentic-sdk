# Modelo de datos

La fábrica separa dos mundos: el **dominio** (objetos en memoria, sin TypeORM) y la **persistencia** (tablas Postgres). Los repositorios traducen entre ambos. GitHub no se persiste: los issues se leen y escriben en vivo.

## Diagrama entidad-relación

```mermaid
erDiagram
  PROJECTS ||--o{ RUNS : "tiene"
  RUNS ||--o{ RUN_EVENTS : "emite"

  PROJECTS {
    uuid id PK
    varchar slug UK
    varchar name
    varchar directory
    varchar repo_owner
    varchar repo_name
    varchar repo_url
    varchar base_branch
    boolean autopilot
    varchar agent
    varchar phase
    text paused_reason
    timestamptz created_at
  }

  RUNS {
    uuid id PK
    uuid project_id FK
    varchar agent
    varchar model
    text prompt
    varchar status
    varchar session_id
    text result_text
    text error
    double cost_usd
    int event_count
    int issue_number
    varchar commit_sha
    varchar role
    varchar outcome
    timestamptz started_at
    timestamptz finished_at
  }

  RUN_EVENTS {
    uuid run_id PK,FK
    int seq PK
    varchar kind
    jsonb payload
    timestamptz created_at
  }
```

## Tabla `projects`

| Columna | Tipo | Notas |
| --- | --- | --- |
| `id` | `uuid` PK | Generado por el dominio. |
| `slug` | `varchar(80)` único | Identificador de la API. |
| `name` | `varchar(200)` | Nombre legible. |
| `directory` | `varchar(200)` | Ruta **relativa** dentro de `work-directory`. |
| `repo_owner` | `varchar(100)` nullable | Dueño del repo. |
| `repo_name` | `varchar(100)` nullable | Nombre del repo. |
| `repo_url` | `varchar(300)` nullable | URL remota. |
| `base_branch` | `varchar(100)` default `main` | Rama donde publica la fábrica. |
| `autopilot` | `boolean` default `false` | Si el orquestador lo toma. |
| `agent` | `varchar(20)` nullable | `claude-code` u `opencode`; `null` = global. |
| `phase` | `varchar(20)` default `building` | `discovery`, `planning`, `building`, `maintenance`, `stopped`. |
| `paused_reason` | `text` nullable | Motivo de la última pausa automática. |
| `created_at` | `timestamptz` default `now()` | Alta del proyecto. |

`repo_owner`, `repo_name` y `repo_url` son nulos en proyectos solo locales (`github: false`).

## Tabla `runs`

| Columna | Tipo | Notas |
| --- | --- | --- |
| `id` | `uuid` PK | Identificador de la corrida. |
| `project_id` | `uuid` FK | `projects.id`, `ON DELETE CASCADE`. Indexado. |
| `agent` | `varchar(20)` | `claude-code` u `opencode`. |
| `model` | `varchar(100)` nullable | Modelo efectivo. |
| `prompt` | `text` | Prompt enviado al agente. |
| `status` | `varchar(20)` | `running`, `succeeded`, `failed`, `interrupted`. |
| `session_id` | `varchar(100)` nullable | Id de sesión del CLI, si lo emite. |
| `result_text` | `text` nullable | Texto final del agente. |
| `error` | `text` nullable | Error acumulado. |
| `cost_usd` | `double precision` nullable | Coste reportado. |
| `event_count` | `int` default `0` | Número de eventos guardados. |
| `issue_number` | `int` nullable | Issue asociado; `null` en corridas manuales. |
| `commit_sha` | `varchar(40)` nullable | SHA publicado; `null` si no hubo commit. |
| `role` | `varchar(20)` nullable | `constructor`, `discovery` o `planner`. |
| `outcome` | `varchar(20)` nullable | Resultado de negocio; `null` si sigue en curso o es manual. |
| `started_at` | `timestamptz` default `now()` | Inicio. |
| `finished_at` | `timestamptz` nullable | Fin. |

## Tabla `run_events`

| Columna | Tipo | Notas |
| --- | --- | --- |
| `run_id` | `uuid` PK, FK | `runs.id`, `ON DELETE CASCADE`. |
| `seq` | `int` PK | Orden dentro de la corrida: 1, 2, 3… |
| `kind` | `varchar(20)` | Tipo de evento normalizado. |
| `payload` | `jsonb` | Cuerpo específico del evento. |
| `created_at` | `timestamptz` default `now()` | Momento de persistencia. |

La clave primaria compuesta `(run_id, seq)` permite paginar con `?after=seq` y reenviar sin duplicados. El stream en vivo usa el mismo `seq` para deduplicar el replay.

## Entidades de dominio

| Entidad | Archivo | Qué representa |
| --- | --- | --- |
| `Project` | `domain/Project.entity.ts` | Configuración y fase del proyecto. |
| `Run` | `domain/Run.entity.ts` | Una ejecución y su resultado. |
| `Issue` | `domain/Issue.entity.ts` | Vista de un issue de GitHub (no se persiste). |

### `Project`

Primitivos (`ProjectPrimitives`):

```ts
{
  id: string;
  slug: string;
  name: string;
  directory: string;
  repository: { owner: string; name: string; baseBranch: string } | null;
  autopilot: boolean;
  agent: string | null;
  phase: string;
  pausedReason: string | null;
  createdAt: string;
}
```

Invariantes principales:

- El `slug` es único y válido.
- `autopilot` requiere `repository`; no se puede activar en `stopped`.
- La fase solo avanza por transiciones permitidas (o la fija una persona).
- `directory` debe quedar dentro de `work-directory` (se valida al resolverlo).

### `Run`

Primitivos (`RunPrimitives`):

```ts
{
  id: string;
  projectId: string;
  agent: string;
  model: string | null;
  prompt: string;
  status: string;
  sessionId: string | null;
  resultText: string | null;
  error: string | null;
  costUsd: number | null;
  eventCount: number;
  issueNumber: number | null;
  commitSha: string | null;
  role: string | null;
  outcome: string | null;
  startedAt: string;
  finishedAt: string | null;
}
```

### `Issue` (vista de GitHub)

```ts
{
  number: number;
  title: string;
  body: string;
  labels: string[];
  createdAt: string;
}
```

El estado de la fábrica no es una columna: se deriva de las etiquetas (`IssueStatus.fromLabels`). `ListProjectIssues` añade `status: string | null`.

### `IssueComment`

```ts
{
  author: string;
  body: string;
  createdAt: string;
  fromFactory: boolean;
}
```

`fromFactory` es `true` si el cuerpo contiene el marcador `<!-- agentic-factory -->`. Así se distingue una respuesta humana de un comentario de la fábrica.

## Máquinas de estado

### Fase del proyecto

```mermaid
stateDiagram-v2
  [*] --> discovery
  discovery --> planning
  planning --> building
  planning --> maintenance
  building --> maintenance
  maintenance --> maintenance
  stopped --> stopped
```

Una persona puede fijar cualquier fase; las transiciones automáticas son las del diagrama. `stopped` no avanza sola.

### Estado de la corrida

```mermaid
stateDiagram-v2
  [*] --> running
  running --> succeeded
  running --> failed
  running --> interrupted
```

Una vez terminal (`succeeded`, `failed`, `interrupted`), no cambia. Un reinicio marca las `running` como `interrupted`.

### Outcome

`RunOutcome` es un valor de negocio, no un estado técnico:

```
done | needs-human | blocked | failed | no-result |
tests-failed | foreign-author | secrets | agent-unavailable
```

Solo `failed`, `no-result` y `tests-failed` son recuperables (reintento). `agent-unavailable` no cuenta intento.

## Value Objects relevantes

| VO | Valores / regla |
| --- | --- |
| `ProjectSlug` | Minúsculas, guiones; identifica la carpeta y la API. |
| `ProjectName` | Nombre legible; de él sale el slug. |
| `RepositoryRef` | `owner`, `name`, `baseBranch`. |
| `ProjectPhase` | `discovery`, `planning`, `building`, `maintenance`, `stopped`. |
| `AgentKind` | `claude-code`, `opencode`. |
| `IssueStatus` | `ready`, `in-progress`, `needs-human`, `review`, `blocked` (+ `ignore`). |
| `IssueRole` | `constructor`, `discovery`, `planner`. |
| `IssuePriority` | `p0`–`p3` (orden de selección). |
| `IssueType` | `feature`, `bug`, etc. |
| `RunStatus` | `running`, `succeeded`, `failed`, `interrupted`. |
| `RunOutcome` | Los nueve valores de arriba. |
| `SecretName` | `[A-Z_][A-Z0-9_]*`; valor no vacío o `null` para borrar. |

## Repositorios

| Token | TypeORM | Memoria |
| --- | --- | --- |
| `PROJECT_REPOSITORY` | `TypeOrmProjectRepository` | `InMemoryProjectRepository` |
| `RUN_REPOSITORY` | `TypeOrmRunRepository` | `InMemoryRunRepository` |

`PERSISTENCE=memory` monta los in-memory. Los tests usan dobles propios y no necesitan base de datos.

## Lo que **no** está en la base de datos

- **Issues y etiquetas:** viven en GitHub. La fábrica los lee con caché de 15 s y los invalida al escribir.
- **Archivos `.factory/`:** viven en el workspace del proyecto.
- **Secretos:** viven en el `.env` del proyecto, nunca en Postgres.
- **Configuración:** vive en variables de entorno, no en tablas.
