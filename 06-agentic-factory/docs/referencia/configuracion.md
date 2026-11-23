# Configuración

Toda la configuración se lee de variables de entorno al arrancar. En desarrollo se cargan desde `06-agentic-factory/.env` (NestJS `ConfigModule`). Los cambios requieren reiniciar el proceso.

> Regla de parseo: los números deben ser finitos y `> 0`; si no, se usa el valor por defecto. Los booleanos son `true` salvo que el valor sea exactamente `false`. `RATE_LIMIT_PAUSE_AT` se recorta a `1`.

## Servidor

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Interfaz de escucha. Si no es localhost y no hay `API_KEY`, se avisa al arrancar. |
| `PORT` | `3010` | Puerto HTTP. |
| `API_KEY` | *(vacío)* | Si se define, exige `x-api-key` (o `?key=` en SSE). Vacío = API abierta. |

## Persistencia

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `PERSISTENCE` | `postgres` | `postgres` o `memory`. En `memory` no se usa la base de datos y se pierde el historial al reiniciar. |
| `DB_HOST` | `127.0.0.1` | Host de Postgres. |
| `DB_PORT` | `5433` | Puerto de Postgres (el compose lo publica en 5433). |
| `DB_USER` | `factory` | Usuario. |
| `DB_PASSWORD` | `factory` | Contraseña. |
| `DB_NAME` | `agentic_factory` | Base de datos. |
| `DB_SYNCHRONIZE` | `true` | TypeORM crea/actualiza tablas al arrancar. En producción real, considéralo un riesgo. |

`docker-compose.yml` usa las mismas variables para el contenedor (`DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT`). Mantenlas alineadas.

## Agentes

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `DEFAULT_AGENT` | `claude-code` | `claude-code` u `opencode`. Se usa si el proyecto no fija agente. |
| `CLAUDE_BIN` | *(auto)* | Ruta al ejecutable. Vacío: `~/.local/bin/claude.exe` en Windows si existe; si no, `claude` del `PATH`. |
| `CLAUDE_MODEL` | *(vacío)* | Modelo para Claude Code. Vacío = el del CLI. `.env.example` sugiere `sonnet` (entra en la suscripción). |
| `CLAUDE_ALLOWED_TOOLS` | *(lista por defecto)* | Lista separada por comas. Vacío = `Read, Edit, Write, Glob, Grep, TodoWrite, WebFetch, WebSearch, Bash, PowerShell`. |
| `CLAUDE_DISALLOWED_TOOLS` | *(lista por defecto)* | Vacío = deniega git de escritura, `gh`, borrados destructivos y herramientas de sesión desatendida. |
| `OPENCODE_BIN` | *(auto)* | Ruta al ejecutable. Vacío: busca en `%APPDATA%\npm`, `~/.opencode/bin`, `%LOCALAPPDATA%\opencode\bin` y `PATH`. |
| `OPENCODE_MODEL` | *(vacío)* | Modelo para OpenCode. |
| `AGENT_TIMEOUT_MS` | `1800000` (30 min) | Tiempo máximo de una corrida. |
| `AGENT_IDLE_TIMEOUT_MS` | `600000` (10 min) | Sin eventos durante este tiempo = proveedor sin respuesta (`agent-unavailable`). |

### Listas de herramientas de Claude Code

Las listas se separan por comas y se pasan tal cual a `--allowedTools` / `--disallowedTools`. Si defines `CLAUDE_ALLOWED_TOOLS`, **reemplazas** la lista por defecto: incluye todo lo que el agente necesite. Si defines `CLAUDE_DISALLOWED_TOOLS`, reemplazas las denegaciones por defecto; hazlo solo si sabes lo que habilitas.

Denegaciones por defecto (aplicadas a `Bash` y `PowerShell`):

```
git commit, git push, git checkout, git switch, git reset, git rebase,
git merge, git remote, git config, gh, rm -rf /, rm -rf ~,
Remove-Item -Recurse -Force C:
```

Más herramientas desatendidas: `CronCreate`, `CronDelete`, `RemoteTrigger`, `PushNotification`, `SendMessage`, `ScheduleWakeup`, `DesignSync`, `EnterWorktree`, `ExitWorktree`, `Monitor`.

## GitHub

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `FACTORY_GITHUB` | `true` | Si es `false`, el alta de un proyecto con `github: true` se crea como local: no se crea un repo nuevo. Los repos existentes se siguen usando. |
| `GITHUB_OWNER` | *(vacío)* | Dueño por defecto de repos nuevos. Vacío = usuario autenticado en `gh`. |
| `FACTORY_GIT_NAME` | *(vacío)* | Nombre de autor/committer de la fábrica. Vacío = `git config --global user.name`. |
| `FACTORY_GIT_EMAIL` | *(vacío)* | Email de autor/committer. Vacío = `git config --global user.email`. |

La fábrica usa la sesión de `gh` para issues, commits, push y workflows. No hay token propio en la configuración.

## Orquestador

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `ORCHESTRATOR_ENABLED` | `true` | Si es `false`, no se programan ticks automáticos. `POST /orchestrator/tick` sigue funcionando. |
| `POLL_INTERVAL_MS` | `60000` | Intervalo entre ticks. El primero ocurre a los 2 s. |
| `MAX_CONCURRENT_RUNS` | `1` | Corridas simultáneas en toda la fábrica. |
| `MAX_RUNS_PER_PROJECT_PER_DAY` | `20` | Cuota diaria por proyecto (cuenta corridas, no tokens). |
| `MAX_OPEN_ISSUES` | `20` | Techo de issues abiertos al crear seguimientos. |
| `RATE_LIMIT_PAUSE_AT` | `0.9` | Utilización de la ventana de Claude (0–1) que pausa las corridas de Claude Code. |
| `MAX_ATTEMPTS` | `2` | Fallos recuperables consecutivos antes de escalar a `needs-human`. |
| `MAX_IDLE_RUNS` | `3` | Corridas `done` sin commit seguidas que pausan el autopilot. |
| `AGENT_COOLDOWN_MS` | `1800000` (30 min) | Descanso tras un `agent-unavailable` para ese agente. |
| `AUTO_TRIAGE` | `true` | Tomar issues sin etiqueta `factory:*` y ponerlos en `ready`. `false` = solo issues etiquetados. |

## Rutas y archivos derivados

No son variables de entorno; se calculan al arrancar:

| Ruta | Valor | Uso |
| --- | --- | --- |
| Raíz de trabajo | `<cwd>/work-directory` | Única raíz permitida para proyectos. |
| Carpeta de proyecto | `work-directory/<directory>` | `directory` sale del `slug`. |
| Memoria | `.factory/memory.md` | Decisiones y aprendizajes duraderos. |
| Handoff | `.factory/handoff.md` | Estado de la última corrida y qué sigue. |
| Fase | `.factory/project.yml` | Fase del proyecto en el repo. |
| Resultado | `.factory/outbox/result.json` | Contrato de salida del agente. Se borra tras leerlo. |
| Secretos | `.env` | Variables del proyecto; se inyectan al verificar y se escanean en el diff. |

El `.gitignore` del proyecto recibe `.factory/outbox/`, `.env`, `.env.local` y `node_modules/` si no están.

## Ejemplo mínimo

```dotenv
HOST=127.0.0.1
PORT=3010
API_KEY=
DB_HOST=127.0.0.1
DB_PORT=5433
DB_USER=factory
DB_PASSWORD=factory
DB_NAME=agentic_factory
DB_SYNCHRONIZE=true
DEFAULT_AGENT=claude-code
CLAUDE_MODEL=sonnet
FACTORY_GITHUB=true
ORCHESTRATOR_ENABLED=true
```

## Ejemplo para pruebas sin Postgres

```dotenv
PERSISTENCE=memory
ORCHESTRATOR_ENABLED=false
DEFAULT_AGENT=claude-code
```

Así puedes levantar la API y probar endpoints sin base de datos ni ticks automáticos.

## Seguridad de la configuración

- No commitees `.env`: contiene `API_KEY`, credenciales de base de datos y, si los pones, secretos.
- Si expones la API fuera de localhost, define `API_KEY` y usa HTTPS por delante (proxy inverso).
- Revisa `CLAUDE_ALLOWED_TOOLS` si lo personalizas: estás ampliando lo que el agente puede hacer.
- Los secretos **de proyecto** no van en este `.env`; van en el `.env` de cada proyecto vía `PUT /projects/:slug/secrets/:name`.
