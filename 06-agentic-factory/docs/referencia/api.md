# API HTTP

La API es REST sobre JSON, con dos endpoints SSE. El contrato formal está en [`openapi.yaml`](openapi.yaml); esta página lo explica con ejemplos.

## Autenticación

Si `API_KEY` está definida, todas las rutas salvo `GET /` exigen:

```http
x-api-key: TU_CLAVE
```

Los endpoints SSE (`GET /events`, `GET /runs/:id/stream`) aceptan además `?key=TU_CLAVE` porque `EventSource` no permite headers. La comparación es en tiempo constante.

`GET /` devuelve el HTML del dashboard sin autenticación; no contiene datos.

## Formato de error

Los errores de dominio pasan por un filtro global:

```json
{
  "statusCode": 400,
  "code": "REQUEST_FIELD_REQUIRED",
  "message": "title is required",
  "path": "/projects/mi-api/issues",
  "timestamp": "2026-11-22T10:00:00.000Z"
}
```

| Situación | HTTP |
| --- | --- |
| Validación (`DomainValidationError`) | `400` |
| No encontrado (`ResourceNotFoundError`) | `404` |
| Transición inválida o conflicto | `409` |
| API key ausente o incorrecta | `401` |

## Resumen de endpoints

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/docs` | Referencia interactiva Scalar (pública). |
| `GET` | `/openapi.yaml` | Contrato OpenAPI en YAML (público). |
| `GET` | `/openapi.json` | Contrato OpenAPI en JSON (público). |
| `GET` | `/` | Dashboard HTML (público). |
| `GET` | `/state` | Estado global: proyectos, corridas activas, cuota, pausa y eventos recientes. |
| `GET` | `/inbox` | Issues que necesitan una persona, de todos los proyectos. |
| `GET` | `/events` | SSE de eventos de la fábrica. |
| `GET` | `/orchestrator` | Configuración efectiva y pausa por cuota. |
| `POST` | `/orchestrator/tick` | Fuerza un tick del bucle. |
| `GET` | `/projects` | Lista proyectos. |
| `POST` | `/projects` | Crea o adopta un proyecto. |
| `POST` | `/projects/from-idea` | Crea repo, fase `discovery` e issue inicial desde una idea. |
| `GET` | `/projects/{slug}` | Detalle de un proyecto. |
| `PATCH` | `/projects/{slug}` | Cambia autopilot, agente o fase. |
| `POST` | `/projects/{slug}/autopilot` | Enciende o apaga el autopilot. |
| `GET` | `/projects/{slug}/issues` | Issues abiertos (`?fresh=1` evita caché). |
| `POST` | `/projects/{slug}/issues` | Crea un issue listo para la fábrica. |
| `GET` | `/projects/{slug}/issues/{number}/comments` | Comentarios del issue. |
| `POST` | `/projects/{slug}/issues/{number}/resume` | Responde y devuelve el issue a `ready`. |
| `POST` | `/projects/{slug}/issues/{number}/close` | Comenta (opcional) y cierra el issue. |
| `GET` | `/projects/{slug}/secrets` | Nombres de secretos (nunca valores). |
| `PUT` | `/projects/{slug}/secrets/{name}` | Crea, actualiza o borra un secreto. |
| `GET` | `/projects/{slug}/runs` | Corridas del proyecto. |
| `POST` | `/projects/{slug}/runs` | Lanza una corrida manual (`202`). |
| `GET` | `/runs/{id}` | Detalle de una corrida. |
| `GET` | `/runs/{id}/events` | Eventos guardados (`?after=seq`). |
| `POST` | `/runs/{id}/cancel` | Cancela una corrida (`202`). |
| `GET` | `/runs/{id}/stream` | SSE de eventos: replay + en vivo. |

## Proyectos

### `GET /projects`

```json
[
  {
    "id": "6f1c…",
    "slug": "mi-api",
    "name": "Mi API",
    "directory": "mi-api",
    "repository": { "owner": "mi-org", "name": "mi-api", "baseBranch": "main" },
    "autopilot": true,
    "agent": "claude-code",
    "phase": "building",
    "pausedReason": null,
    "createdAt": "2026-11-20T12:00:00.000Z"
  }
]
```

### `POST /projects`

Crea un proyecto nuevo o adopta un repositorio existente.

```json
{
  "name": "mi-api",
  "github": true,
  "owner": "mi-org",
  "repo": "mi-api",
  "visibility": "private",
  "agent": "claude-code",
  "phase": "building",
  "autopilot": true
}
```

| Campo | Tipo | Por defecto | Notas |
| --- | --- | --- | --- |
| `name` | string | — | Obligatorio. De aquí sale el `slug`. |
| `github` | boolean | `true` | `false` = solo local. |
| `owner` | string | `GITHUB_OWNER`/usuario de `gh` | Dueño del repo. |
| `repo` | string | `slug` | Si existe, se adopta. |
| `visibility` | `private` \| `public` | `private` | Solo al crear. |
| `agent` | `claude-code` \| `opencode` \| null | global | Agente preferido. |
| `phase` | fase | `building` | Se respeta `.factory/project.yml` si existe. |
| `autopilot` | boolean | `false` | Requiere repositorio. |

Devuelve `201` con el proyecto.

### `POST /projects/from-idea`

```json
{
  "idea": "Una app web para organizar recetas y generar listas de compra",
  "name": "recetario",
  "owner": "mi-org",
  "visibility": "private",
  "agent": "claude-code"
}
```

`idea` es obligatorio (10–20 000 caracteres). Devuelve `201`:

```json
{ "project": { "…": "…", "phase": "discovery", "autopilot": true }, "issue": 1 }
```

### `GET /projects/{slug}`

Devuelve el mismo objeto `Project`. `404` si no existe.

### `PATCH /projects/{slug}`

```json
{ "autopilot": true, "agent": "opencode", "phase": "maintenance" }
```

Todos los campos son opcionales. Poner `phase: "stopped"` apaga el autopilot.

### `POST /projects/{slug}/autopilot`

```json
{ "enabled": false }
```

Devuelve `200` con el proyecto actualizado.

## Issues

### `GET /projects/{slug}/issues`

Devuelve los issues abiertos:

```json
[
  {
    "number": 42,
    "title": "Añadir paginación",
    "body": "…",
    "labels": ["factory:ready", "priority:p2", "type:feature"],
    "createdAt": "2026-11-21T09:00:00.000Z",
    "status": "ready"
  }
]
```

`status` es `null` si el issue no tiene etiqueta `factory:*`. Usa `?fresh=1` para saltar la caché de 15 s.

### `POST /projects/{slug}/issues`

```json
{
  "title": "Añadir paginación a /users",
  "body": "20 por página y cursor.",
  "type": "feature",
  "priority": "p2"
}
```

`title` es obligatorio. `type` por defecto `feature`; `priority` por defecto la del dominio. Devuelve `201` con `{ "number": 43 }`.

### `GET /projects/{slug}/issues/{number}/comments`

```json
[
  {
    "author": "tu-usuario",
    "body": "…",
    "createdAt": "2026-11-21T09:05:00.000Z",
    "fromFactory": false
  }
]
```

`fromFactory` indica si el comentario lleva el marcador `<!-- agentic-factory -->`.

### `POST /projects/{slug}/issues/{number}/resume`

```json
{ "comment": "Usa la tabla existente." }
```

`comment` es opcional. Publica un comentario humano y pone el issue en `factory:ready`. Devuelve `{ "number": 42, "status": "ready" }`. `404` si el issue no está abierto.

### `POST /projects/{slug}/issues/{number}/close`

Mismo cuerpo. Comenta (opcional) y cierra el issue. Devuelve `{ "number": 42, "status": "closed" }`.

## Secretos

### `GET /projects/{slug}/secrets`

```json
["DATABASE_URL", "STRIPE_KEY"]
```

Solo nombres; los valores nunca salen de la máquina.

### `PUT /projects/{slug}/secrets/{name}`

```json
{ "value": "postgres://localhost/test" }
```

`name` debe cumplir `[A-Z_][A-Z0-9_]*`. `value: null` borra el secreto. Devuelve la lista actualizada de nombres.

## Corridas

### `GET /projects/{slug}/runs`

```json
[
  {
    "id": "0b9e…",
    "projectId": "6f1c…",
    "agent": "claude-code",
    "model": "sonnet",
    "prompt": "…",
    "status": "succeeded",
    "sessionId": "…",
    "resultText": "…",
    "error": null,
    "costUsd": 0.12,
    "eventCount": 84,
    "issueNumber": 42,
    "commitSha": "a1b2c3…",
    "role": "constructor",
    "outcome": "done",
    "startedAt": "2026-11-22T09:00:00.000Z",
    "finishedAt": "2026-11-22T09:07:00.000Z"
  }
]
```

### `POST /projects/{slug}/runs`

```json
{ "prompt": "Revisa el README.", "agent": "claude-code", "model": "sonnet" }
```

`prompt` es obligatorio. Devuelve `202` con la corrida. No espera a que termine ni pasa por la lógica de issues.

### `GET /runs/{id}`

Devuelve una corrida. `id` debe ser UUID (`400` si no lo es, `404` si no existe).

### `GET /runs/{id}/events?after=seq`

Devuelve eventos guardados con `seq > after`:

```json
[
  {
    "seq": 12,
    "kind": "verify",
    "payload": { "ok": true, "command": "pnpm test", "output": "…" },
    "createdAt": "2026-11-22T09:06:00.000Z"
  }
]
```

`after` se parsea como entero positivo; cualquier otro valor equivale a `0`.

### `POST /runs/{id}/cancel`

Devuelve `202` con una confirmación. Aborta el proceso de la corrida; al capturar la interrupción, la corrida termina con estado `failed`.

```json
{ "cancelled": true }
```

Devuelve `404` si la corrida no existe o no está en progreso.

### `GET /runs/{id}/stream?after=seq`

SSE. Primero reproduce los eventos guardados después de `after` y luego sigue los nuevos hasta que la corrida termina. Cada mensaje usa `id: seq` y `event: kind`:

```
id: 12
event: verify
data: {"seq":12,"kind":"verify","payload":{…},"createdAt":"…"}
```

## Estado global

### `GET /state`

```json
{
  "projects": ["…"],
  "activeRuns": ["…"],
  "pause": null,
  "config": {
    "enabled": true,
    "pollIntervalMs": 60000,
    "maxConcurrentRuns": 1,
    "maxRunsPerProjectPerDay": 20,
    "maxOpenIssues": 20,
    "rateLimitPauseAt": 0.9,
    "maxAttempts": 2,
    "maxIdleRuns": 3,
    "agentCooldownMs": 1800000,
    "autoTriage": true
  },
  "recentEvents": ["…"],
  "dailyRuns": {
    "mi-api": { "used": 3, "limit": 20, "freesAt": "2026-11-23T09:00:00.000Z" }
  }
}
```

`pause` es `null` o un texto con el motivo.

### `GET /inbox`

```json
[
  {
    "project": "mi-api",
    "url": "https://github.com/mi-org/mi-api/issues/42",
    "number": 42,
    "title": "Añadir paginación",
    "body": "…",
    "labels": ["factory:needs-human"],
    "createdAt": "…",
    "status": "needs-human"
  }
]
```

Solo incluye proyectos con repositorio y fase distinta de `stopped`.

### `GET /orchestrator`

```json
{
  "config": { "enabled": true, "pollIntervalMs": 60000, "…": "…" },
  "pause": null
}
```

### `POST /orchestrator/tick`

Fuerza una vuelta. Devuelve un array de acciones realizadas (`[]` si ya había un tick en curso).

### `GET /events`

SSE de eventos globales de la fábrica. Cada mensaje usa `event: <tipo>`:

| Tipo | Cuándo |
| --- | --- |
| `run.started` | Se lanza una corrida. |
| `run.finished` | Termina una corrida. |
| `issue.updated` | Cambia el estado de un issue. |
| `project.created` | Se crea un proyecto. |
| `project.updated` | Cambia autopilot, agente o fase. |
| `orchestrator.pause` / `orchestrator.resume` | Se pausa o reanuda el bucle. |

## Ejemplo completo con curl

```bash
BASE=http://127.0.0.1:3010
KEY="tu-clave"   # vacío si no usas API_KEY

# Crear desde una idea
curl -s -X POST "$BASE/projects/from-idea" \
  -H "content-type: application/json" -H "x-api-key: $KEY" \
  -d '{"idea":"Una app de recetas con listas de compra","name":"recetario"}'

# Forzar un tick
curl -s -X POST "$BASE/orchestrator/tick" -H "x-api-key: $KEY"

# Ver el estado
curl -s "$BASE/state" -H "x-api-key: $KEY" | jq

# Seguir la primera corrida (SSE)
curl -N "$BASE/runs/<uuid>/stream?key=$KEY"
```
