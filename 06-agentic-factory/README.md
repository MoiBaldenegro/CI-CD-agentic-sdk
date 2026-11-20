# 06 · Agentic Factory

Fábrica de proyectos con agentes. Cada corrida es una **sesión efímera** de un CLI de agente
(Claude Code u OpenCode) que usa **tu suscripción** y muere al terminar. La memoria entre
sesiones vive en archivos del proyecto. Plan completo: [docs/PLAN.md](docs/PLAN.md); detalle por fase en [docs/fases/](docs/fases/).

Estado: **fase 1 (fundaciones)**: proyectos, corridas, eventos en vivo y memoria en archivos.

## Arranque

```bash
pnpm install
cp .env.example .env
pnpm db:up          # Postgres propio en 127.0.0.1:5433
pnpm build && pnpm start   # http://127.0.0.1:3010
```

Requisitos: `claude` logueado con tu suscripción y/o `opencode` configurado en la máquina.

## API

| Método | Ruta | Qué hace |
| --- | --- | --- |
| POST | `/projects` `{name}` | Crea `work-directory/<slug>` con `.factory/memory.md` y `handoff.md` |
| GET | `/projects` | Lista proyectos |
| POST | `/projects/:slug/runs` `{prompt, agent?, model?}` | Lanza una sesión (`claude-code` u `opencode`); 409 si ya hay una en curso |
| GET | `/projects/:slug/runs` | Corridas del proyecto |
| GET | `/runs/:id` | Estado, resultado, costo |
| GET | `/runs/:id/events?after=N` | Eventos guardados |
| GET | `/runs/:id/stream` | Eventos en vivo (SSE) |
| POST | `/runs/:id/cancel` | Cancela la corrida |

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

## Memoria (sesiones efímeras)

Cada sesión lee al empezar y actualiza al terminar:

- `.factory/memory.md`: decisiones y convenciones duraderas.
- `.factory/handoff.md`: estado de la última corrida y siguiente paso.
- `docs/`: visión, arquitectura y backlog (fases siguientes).

Regla no negociable (AGENTS.md): todo se trabaja dentro de `./work-directory`.
