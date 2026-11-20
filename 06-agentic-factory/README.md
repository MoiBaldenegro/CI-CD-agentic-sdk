# 06 · Agentic Factory

Fábrica de proyectos con agentes. Cada corrida es una **sesión efímera** de un CLI de agente
(Claude Code u OpenCode) que usa **tu suscripción** y muere al terminar. La memoria entre
sesiones vive en archivos del proyecto. Plan completo: [docs/PLAN.md](docs/PLAN.md); detalle por fase en [docs/fases/](docs/fases/).

Estado: **fase 2 (GitHub como estado)**. Cada proyecto es un repo. El orquestador toma un issue
`factory:ready` y una sesión lo resuelve. Después la fábrica publica en `main`, cierra el issue y abre el siguiente.

## Arranque

```bash
pnpm install
cp .env.example .env
pnpm db:up          # Postgres propio en 127.0.0.1:5433
pnpm build && pnpm start   # http://127.0.0.1:3010
```

Requisitos en la máquina:

- `claude` con sesión iniciada con tu suscripción, u `opencode` configurado (o los dos).
- `gh auth login` ya hecho.

## API

| Método | Ruta | Qué hace |
| --- | --- | --- |
| POST | `/projects` `{name, owner?, repo?, visibility?, agent?, github?}` | Crea o reutiliza el repo en GitHub, lo clona en `work-directory/<slug>` con la memoria y crea las etiquetas. Con `github:false` el proyecto queda solo local |
| POST | `/projects/:slug/autopilot` `{enabled}` | Enciende o apaga el bucle de issues del proyecto |
| PATCH | `/projects/:slug` `{autopilot?, agent?}` | Cambia el autopilot o el agente del proyecto (`null` = el de la fábrica) |
| GET | `/projects` | Lista proyectos |
| POST | `/projects/:slug/runs` `{prompt, agent?, model?}` | Lanza una sesión (`claude-code` u `opencode`); 409 si ya hay una en curso |
| GET | `/projects/:slug/runs` | Corridas del proyecto |
| GET | `/runs/:id` | Estado, resultado, costo |
| GET | `/runs/:id/events?after=N` | Eventos guardados |
| GET | `/runs/:id/stream` | Eventos en vivo (SSE) |
| POST | `/runs/:id/cancel` | Cancela la corrida |
| GET | `/orchestrator` | Configuración, y si está en pausa por la ventana de la suscripción |
| POST | `/orchestrator/tick` | Fuerza una vuelta del bucle sin esperar al intervalo |

```bash
curl -X POST localhost:3010/projects -H 'content-type: application/json' -d '{"name":"Mi app"}'
curl -X POST localhost:3010/projects/mi-app/runs -H 'content-type: application/json' -d '{"prompt":"Crea un README"}'
curl -N localhost:3010/runs/<id>/stream
```

## Cómo corre un agente

- **Claude Code:** `claude -p --output-format stream-json` sin persistencia de sesión, sin tu
  configuración de usuario ni MCPs, con ediciones permitidas y solo las herramientas de
  `CLAUDE_ALLOWED_TOOLS`. Lo que pediría permiso se deniega solo. Se quita `ANTHROPIC_API_KEY`
  del entorno para que use la suscripción.
- **OpenCode:** `opencode run --format json`, con `external_directory: deny`.
- Ambos escriben eventos normalizados en `run_events`: `session`, `text`, `tool_call`,
  `tool_result`, `usage`, `rate_limit` (uso de tu ventana de 5 h en Claude), `result`, `error`.

## Bucle de issues (fase 2)

1. Cada `POLL_INTERVAL_MS` el orquestador revisa los proyectos con autopilot.
2. Toma el issue `factory:ready` más prioritario:
   - el orden va de `priority:p0` a `p3`;
   - un issue sin prioridad cuenta como p2;
   - si hay empate, gana el más viejo.

   Lo pasa a `factory:in-progress` y comenta el id de la corrida.
3. Antes de la sesión, el clon se deja idéntico a `origin/main`. El agente trabaja sin commit ni push.
   Al final escribe `.factory/outbox/result.json` con:
   - el estado: `done`, `needs-human` o `blocked`;
   - un resumen;
   - los siguientes issues.
4. Si la corrida salió bien, la fábrica commitea con su identidad y hace push a `main`.
5. Según el resultado:
   - `done`: cierra el issue y abre hasta 3 siguientes, sin duplicar títulos que ya estén abiertos.
   - `needs-human` o `blocked`: deja el issue con esa etiqueta y un comentario.
   - Si la corrida falla, si no hay `result.json` o si hay commits de otra identidad, el issue queda en `factory:review`.

Frenos:

- una corrida a la vez por proyecto;
- `MAX_CONCURRENT_RUNS` corridas en total;
- `MAX_RUNS_PER_PROJECT_PER_DAY`;
- `MAX_OPEN_ISSUES`;
- pausa global cuando el uso de la ventana de 5 h de Claude pasa de `RATE_LIMIT_PAUSE_AT`.

Para devolver un issue a la cola, ponle de nuevo la etiqueta `factory:ready`.
Detalle: [docs/fases/fase-2-github.md](docs/fases/fase-2-github.md).

## Memoria (sesiones efímeras)

Cada sesión lee al empezar y actualiza al terminar:

- `.factory/memory.md`: decisiones y convenciones duraderas.
- `.factory/handoff.md`: estado de la última corrida y siguiente paso.
- `docs/`: visión, arquitectura y backlog (fases siguientes).

Regla no negociable (AGENTS.md): todo se trabaja dentro de `./work-directory`.
