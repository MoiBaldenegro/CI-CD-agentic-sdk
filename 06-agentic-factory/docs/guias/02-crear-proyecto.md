# Crear un proyecto

Un proyecto es un repositorio más su configuración. Puedes crearlo desde una idea (repo nuevo) o adoptar un repositorio existente. En ambos casos la fábrica prepara el workspace, asegura las etiquetas y deja el trabajo en GitHub.

## Antes de empezar

- La fábrica debe estar corriendo ([Instalación](01-instalacion.md)).
- `gh auth status` debe funcionar con la cuenta que verá los repos.
- `FACTORY_GITHUB=true` si quieres que la fábrica cree repositorios nuevos en GitHub.
- Si usas `API_KEY`, envía el header `x-api-key` en todas las llamadas.

## Opción A — Desde una idea (repo nuevo)

La fábrica crea el repositorio, lo deja en fase `discovery`, abre un issue con tu idea y enciende el autopilot. El agente de descubrimiento entenderá el problema y propondrá un plan.

### Desde el dashboard

1. Abre <http://127.0.0.1:3010/>.
2. En «Nuevo proyecto», elige la pestaña de idea.
3. Escribe la idea (mínimo 10 caracteres) y, si quieres, un nombre.
4. Envía. El proyecto aparece con su issue de descubrimiento.

### Por API

```bash
curl -X POST http://127.0.0.1:3010/projects/from-idea \
  -H "content-type: application/json" \
  -d '{
    "idea": "Una app web para organizar recetas de cocina y generar listas de compra",
    "name": "recetario",
    "visibility": "private",
    "agent": "claude-code"
  }'
```

| Campo | Obligatorio | Notas |
| --- | --- | --- |
| `idea` | Sí | Entre 10 y 20 000 caracteres. Es el cuerpo del issue inicial. |
| `name` | No | Nombre legible; si falta, se deriva de la idea. |
| `owner` | No | Dueño del repo; vacío usa `GITHUB_OWNER` o tu usuario de `gh`. |
| `visibility` | No | `private` (por defecto) o `public`. |
| `agent` | No | `claude-code` u `opencode`; vacío usa el agente por defecto. |

Respuesta (resumida):

```json
{
  "project": {
    "id": "…",
    "slug": "recetario",
    "name": "Recetario",
    "directory": "recetario",
    "repository": { "owner": "tu-usuario", "name": "recetario", "baseBranch": "main" },
    "autopilot": true,
    "agent": "claude-code",
    "phase": "discovery",
    "pausedReason": null,
    "createdAt": "2026-…"
  },
  "issue": 1
}
```

El issue `#1` lleva la idea y la etiqueta `role:discovery`. En el siguiente tick (o al forzar `POST /orchestrator/tick`), el agente de descubrimiento empieza.

## Opción B — Adoptar un repositorio existente

```bash
curl -X POST http://127.0.0.1:3010/projects \
  -H "content-type: application/json" \
  -d '{
    "name": "mi-api",
    "owner": "mi-organizacion",
    "repo": "mi-api",
    "github": true,
    "phase": "building",
    "autopilot": true,
    "agent": "opencode"
  }'
```

| Campo | Por defecto | Notas |
| --- | --- | --- |
| `name` | — | Obligatorio; de aquí sale el `slug`. |
| `github` | `true` | `false` crea un proyecto solo local, sin repo remoto. |
| `owner` | `GITHUB_OWNER` o tu usuario | Dueño del repo. |
| `repo` | el `slug` | Si el repo ya existe, se **adopta**; si no, se crea. |
| `visibility` | `private` | Solo aplica al crear. |
| `phase` | `building` | Si el repo ya trae `.factory/project.yml`, se respeta su fase. |
| `autopilot` | `false` | Con `github: true` puedes encenderlo; requiere repositorio. |
| `agent` | el global | `claude-code` u `opencode`. |

Al adoptar un repo, la fábrica clona en `work-directory/<slug>`. La carpeta debe estar vacía o no existir: si ya hay una copia con archivos, el alta falla con `PROJECT_DIRECTORY_NOT_EMPTY`. No pisa `.factory/memory.md` ni `.factory/handoff.md` existentes.

## Qué hace la fábrica al crear el proyecto

1. Deriva el `slug` del nombre (minúsculas, guiones) y lo usa como carpeta.
2. Crea o adopta el repositorio en GitHub (si `github: true`).
3. Prepara el workspace dentro de `work-directory/`.
4. Escribe `.factory/memory.md`, `.factory/handoff.md` y `.factory/project.yml` si faltan.
5. Añade a `.gitignore` las entradas de la fábrica (`.factory/outbox/`, `.env`, etc.).
6. Asegura las etiquetas `factory:*`, `role:*`, `type:*` y `priority:*`.
7. Abre el issue inicial si vienes de una idea.

## Dar trabajo a la fábrica

La fábrica solo toma issues con `factory:ready`. Tienes tres formas de crear trabajo:

### Desde el dashboard
El panel del proyecto permite crear un issue con título, cuerpo, tipo y prioridad.

### Por API

```bash
curl -X POST http://127.0.0.1:3010/projects/mi-api/issues \
  -H "content-type: application/json" \
  -d '{
    "title": "Añadir paginación a /users",
    "body": "Devolver 20 por página y un cursor.",
    "type": "feature",
    "priority": "p2"
  }'
```

El issue se crea ya con `factory:ready` (y las etiquetas de tipo y prioridad).

### Directo en GitHub

Crea el issue con la etiqueta `factory:ready`. Si no pones etiqueta de estado y `AUTO_TRIAGE=true` (por defecto), el orquestador lo etiqueta como `factory:ready` en el siguiente tick. Para que lo ignore, ponle `factory:ignore`.

### Elegir rol

| Quieres… | Etiqueta |
| --- | --- |
| Que lo implemente un constructor | *(ninguna de rol)* |
| Descubrimiento / entender el problema | `role:discovery` |
| Planificar y descomponer | `role:planner` |

## Encender o apagar el autopilot

```bash
# Apagar (no se lanzan nuevas corridas)
curl -X POST http://127.0.0.1:3010/projects/mi-api/autopilot \
  -H "content-type: application/json" -d '{"enabled": false}'

# Encender
curl -X POST http://127.0.0.1:3010/projects/mi-api/autopilot \
  -H "content-type: application/json" -d '{"enabled": true}'
```

También puedes cambiar la fase o el agente:

```bash
curl -X PATCH http://127.0.0.1:3010/projects/mi-api \
  -H "content-type: application/json" \
  -d '{"phase": "maintenance", "agent": "opencode"}'
```

## Secretos del proyecto

Si los tests necesitan variables (una base de datos de prueba, una clave de un servicio), guárdalas en el `.env` del proyecto. Los valores nunca salen de la máquina: la API solo devuelve los **nombres**.

```bash
# Listar nombres
curl http://127.0.0.1:3010/projects/mi-api/secrets

# Crear o actualizar
curl -X PUT http://127.0.0.1:3010/projects/mi-api/secrets/DATABASE_URL \
  -H "content-type: application/json" \
  -d '{"value": "postgres://localhost/test"}'

# Borrar (value null)
curl -X PUT http://127.0.0.1:3010/projects/mi-api/secrets/DATABASE_URL \
  -H "content-type: application/json" -d '{"value": null}'
```

El nombre debe cumplir `[A-Z_][A-Z0-9_]*`. El archivo se escribe con permisos `0600` y se inyecta al verificar los tests.

## Comprobar que arrancó

```bash
curl http://127.0.0.1:3010/projects/mi-api
curl http://127.0.0.1:3010/projects/mi-api/issues
```

En el dashboard verás el proyecto y, si hay una corrida, sus eventos en vivo. Si algo no avanza, revisa [Operar y recuperar](03-operar-y-recuperar.md) y [Troubleshooting](04-troubleshooting.md).
