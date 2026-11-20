# 06 · Agentic Factory

Fábrica autónoma de proyectos. Cada corrida es una **sesión efímera** de un CLI de agente
(Claude Code u OpenCode) que usa **tu suscripción** y muere al terminar. La memoria entre
sesiones vive en archivos del repo de cada proyecto, y GitHub es la fuente de verdad.

Plan completo en [docs/PLAN.md](docs/PLAN.md), con el detalle por fase en [docs/fases/](docs/fases/).

**Estado: fases 1 a 7 implementadas y probadas en vivo** (la 6, sin la corrida de 24 h). El ciclo completo funciona:

1. Le das una idea.
2. Descubrimiento pregunta lo que falta y escribe la visión.
3. El planificador escribe la arquitectura y arma el backlog.
4. Los constructores lo resuelven issue por issue (tests antes de publicar, push a `main`, siguiente issue).
5. La línea se pausa sola cuando necesita a una persona y retoma cuando respondes.
6. Al cumplir el checklist *production-ready*, pasa a mantenimiento y solo atiende issues nuevos.

## Arranque

```bash
pnpm install
cp .env.example .env
pnpm db:up                 # Postgres propio en 127.0.0.1:5433
pnpm build && pnpm start   # dashboard en http://127.0.0.1:3010/
```

Requisitos en la máquina:

- `claude` con sesión iniciada con tu suscripción, u `opencode` configurado (o los dos).
- `gh auth login` ya hecho.

**Usa `CLAUDE_MODEL=sonnet`.** El modelo por defecto del CLI puede pedir créditos de uso aparte.

## Uso rápido

```bash
# Una línea nueva desde una frase (repo privado, fase discovery, autopilot encendido)
curl -X POST localhost:3010/projects/from-idea -H 'content-type: application/json' \
  -d '{"idea":"Quiero una CLI que convierta recetas en listas de compras"}'

# Adoptar un repo existente (respeta .factory/project.yml si ya lo tiene)
curl -X POST localhost:3010/projects -H 'content-type: application/json' \
  -d '{"name":"Mi repo","repo":"mi-repo","autopilot":true}'
```

O abre el dashboard y usa **Nueva línea**.

## API

| Método | Ruta | Qué hace |
| --- | --- | --- |
| POST | `/projects/from-idea` `{idea, name?, agent?, visibility?}` | Repo nuevo, fase `discovery`, issue de descubrimiento y autopilot |
| POST | `/projects` `{name, owner?, repo?, visibility?, agent?, phase?, autopilot?, github?}` | Crea o adopta un repo, lo clona en `work-directory/<slug>` y prepara memoria, `.gitignore`, `project.yml` y etiquetas |
| PATCH | `/projects/:slug` `{autopilot?, agent?, phase?}` | Autopilot, agente, o fase (`maintenance`, `stopped` detiene, `building` reactiva) |
| GET | `/projects`, `/projects/:slug` | Proyectos |
| GET / POST | `/projects/:slug/issues` | Issues abiertos con su estado / crear uno `factory:ready` |
| GET | `/projects/:slug/issues/:n/comments` | Conversación del issue |
| POST | `/projects/:slug/issues/:n/resume` `{comment?}` | Responder como humano y devolver el issue a la cola |
| GET / PUT | `/projects/:slug/secrets[/:NOMBRE]` `{value}` | Nombres de los secretos / guardar o borrar uno en el `.env` local |
| POST / GET | `/projects/:slug/runs` | Corrida manual con `{prompt, agent?, model?}` / historial |
| GET | `/runs/:id`, `/runs/:id/events?after=N`, `/runs/:id/stream` (SSE) | Corrida, eventos guardados, eventos en vivo |
| POST | `/runs/:id/cancel` | Cancela una corrida |
| GET | `/state`, `/inbox`, `/events` (SSE) | Vista global, bandeja "te necesitan", eventos de la fábrica en vivo |
| GET / POST | `/orchestrator`, `/orchestrator/tick` | Configuración y pausa / forzar una vuelta del bucle |

Si defines `API_KEY`, todo pide el header `x-api-key`. Los SSE también aceptan `?key=`.

## Cómo trabaja la fábrica

- **Agentes:**
  - `claude -p --output-format stream-json` corre sin persistencia ni tu configuración, con
    herramientas limitadas y git solo de lectura.
  - `opencode run --format json` corre con `external_directory: deny`.
  - A los dos se les quita `ANTHROPIC_API_KEY` del entorno para que usen tu suscripción.
- **Contrato:** el agente no hace commit, push ni crea issues. Escribe `.factory/outbox/result.json`
  con `done`, `needs-human` o `blocked`, un resumen, los siguientes issues y `productionReady`.
- **Roles** (etiqueta `role:*`): descubrimiento, planificador y constructor. El revisor (tests) y
  el mantenedor (triaje) son código, no LLM. Ver [fase 5](docs/fases/fase-5-idea-a-backlog.md).
- **Antes de publicar:**
  - instala dependencias y corre la suite de tests, con los secretos del `.env` en el entorno;
  - escanea el diff en busca de secretos;
  - solo entonces hace push a `main` con tu identidad.
- **Pausa humana:**
  - `needs-human` comenta exactamente qué se necesita;
  - tu comentario en GitHub o desde el dashboard la reanuda sola ([fase 3](docs/fases/fase-3-pausa-humana.md));
  - fallos recuperables se reintentan `MAX_ATTEMPTS` veces antes de pedirte ayuda.
- **Frenos:**
  - una corrida por proyecto;
  - `MAX_CONCURRENT_RUNS`;
  - reparto justo entre líneas;
  - topes diarios y de issues abiertos;
  - pausa por la ventana de 5 h de Claude (solo afecta a proyectos con Claude Code);
  - pausa automática tras `MAX_IDLE_RUNS` corridas sin cambios.
- **Fases:** `discovery`, `planning`, `building`, `maintenance` y `stopped`. Se guardan en la base y en
  `.factory/project.yml` del repo ([fase 7](docs/fases/fase-7-mantenimiento.md)).

## Arquitectura

Misma estructura y convenciones que `05-api/nest-agentic-api` (hexagonal, núcleo en una librería Nest):

```text
libs/factory/src/                       # núcleo: no conoce Nest HTTP, GitHub ni CLIs
  factory-core.module.ts                # DynamicModule register/registerAsync (CORE_OPTIONS)
  factory.tokens.ts                     # tokens de los puertos de salida
  core/domain/
    Project.entity.ts, Run.entity.ts, Issue.entity.ts, AgentEvent.ts
    value-objects/{project,agent,run,issue}/*.vo.ts
    exceptions/                         # DomainValidation, ResourceNotFound/Conflict, InvalidStateTransition
    outbound/*.port.ts                  # repos, AgentGateway, IssueTracker, RepositoryHost, Workspace...
    services/                           # protocolos (memoria, issues, backlog, production-ready)
      contracts/*.port.ts               # y servicios de dominio con su contrato
  core/application/
    use-cases/{projects,issues,runs,orchestrator}/*.use-case.ts
    services/*ApplicationService.ts     # fachadas que usan los controladores
libs/persistence/                       # PostgresDbModule (copiado de 05)
src/
  global/                               # GlobalModule, *.config.ts, database/
  shared/{auth,filters}/                # ApiKeyGuard + @Public(), DomainExceptionFilter
  modules/bounded/factory/
    factory.module.ts                   # controladores + OrchestratorScheduler
    core/core.module.ts                 # FactoryCoreModule.registerAsync con los adaptadores
    controllers/                        # HTTP/SSE; convierten DTOs a value objects
    infrastructure/
      agents/                           # ClaudeCodeCliAgentAdapter, OpenCodeCliAgentAdapter, parsers
      github/                           # GhCliIssueTracker, GhCliRepositoryHost, secret-scan
      workspace/                        # FsProjectWorkspace, NpmProjectVerifier
      persistence/                      # TypeORM + en memoria
      events/, orchestrator/
```

Las pruebas viven en carpetas `tests/` junto al código. `factory-loop.spec.ts` ejercita el bucle completo
(tick → corrida → cierre) con dobles en memoria de cada puerto, sin GitHub ni CLIs.

## Memoria (sesiones efímeras)

Cada sesión lee al empezar y actualiza al terminar:

- `.factory/memory.md`: decisiones y convenciones duraderas.
- `.factory/handoff.md`: estado de la última corrida y siguiente paso.
- `docs/vision.md`, `docs/architecture.md`, `docs/backlog.md`: el producto.
- El issue y su conversación: la tarea concreta.

Regla no negociable (AGENTS.md): todo se trabaja dentro de `./work-directory`.
