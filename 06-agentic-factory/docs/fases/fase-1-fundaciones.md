# Fase 1 — Fundaciones

Estado: **hecha (2026-11-19)**.

## Qué se construyó

| Pieza | Archivo | Qué hace |
| --- | --- | --- |
| Sandbox | `src/modules/bounded/factory/infrastructure/workspace/fs-project-workspace.ts` | Toda ruta de proyecto se resuelve dentro de `./work-directory`; lo demás se rechaza |
| Eventos normalizados | `libs/factory/src/core/domain/AgentEvent.ts` | `session`, `text`, `tool_call`, `tool_result`, `usage`, `rate_limit`, `result`, `error` |
| Parser Claude Code | `src/modules/bounded/factory/infrastructure/agents/parsers/claude-code.parser.ts` | Traduce `claude -p --output-format stream-json --verbose` |
| Parser OpenCode | `src/modules/bounded/factory/infrastructure/agents/parsers/opencode.parser.ts` | Traduce `opencode run --format json` |
| Proceso CLI | `src/modules/bounded/factory/infrastructure/agents/cli-process.ts` | Lanza el CLI, lee JSONL en vivo, timeout y cancelación (mata el árbol) |
| Runner Claude Code | `src/modules/bounded/factory/infrastructure/agents/ClaudeCodeCliAgentAdapter.ts` | Sesión efímera con la suscripción (ver abajo) |
| Runner OpenCode | `src/modules/bounded/factory/infrastructure/agents/OpenCodeCliAgentAdapter.ts` | Instrucciones por archivo temporal, `external_directory: deny` |
| Memoria | `libs/factory/src/core/domain/services/SessionMemoryProtocol.ts` | Crea `.factory/memory.md` y `handoff.md`; prompt de sistema de cada sesión |
| Persistencia | `src/modules/bounded/factory/infrastructure/persistence/*.orm-entity.ts` | Tablas `projects`, `runs`, `run_events` (Postgres) |
| Corridas | `libs/factory/src/core/domain/services/RunExecutionService.ts` | Una corrida a la vez por proyecto, eventos en orden, stream en vivo, recuperación tras reinicio |
| API | `src/modules/bounded/factory/controllers/` | REST + SSE (ver README) |

## Cómo se lanza Claude Code

```
claude -p --output-format stream-json --verbose
  --permission-mode acceptEdits --permission-prompts none
  --no-session-persistence --setting-sources "" --strict-mcp-config
  --append-system-prompt <protocolo de memoria>
  --allowedTools <CLAUDE_ALLOWED_TOOLS> --disallowedTools <CLAUDE_DISALLOWED_TOOLS>
  (el prompt va por stdin)
```

- **Suscripción, no API:** se quitan `ANTHROPIC_API_KEY` y `ANTHROPIC_AUTH_TOKEN` del entorno del hijo.
- **Desatendido:** lo que pediría permiso y no está permitido se deniega solo; nunca se cuelga esperando.
- **Aislado:** no carga tu configuración de usuario, ni la del proyecto, ni tus MCPs, así que un agente no puede darse permisos escribiendo `.claude/settings.json`.
- **Efímero:** sin persistencia de sesión; la continuidad la dan los archivos de memoria.

## Prueba de salida (2026-11-19)

1. `POST /projects {"name":"Prueba Fase 1"}`: creó `work-directory/prueba-fase-1/.factory/`.
2. Corrida con Claude Code (sonnet): leyó la memoria, creó `README.md` y `hola.js`, actualizó handoff y memoria. 19 eventos en vivo por SSE y guardados en `run_events`.
3. Corrida con OpenCode en una **sesión nueva**: contó lo que hizo la anterior leyendo solo la memoria, agregó `adios` a `hola.js`, lo ejecutó y actualizó el handoff. 21 eventos.
4. Una segunda corrida simultánea sobre el mismo proyecto devolvió 409.

30 tests unitarios en verde (parsers, sandbox, memoria, argumentos del CLI, proceso JSONL con un CLI falso).

## Pendientes detectados

- OpenCode tiene permisos más amplios que Claude Code (ejecuta bash libremente dentro del proyecto). Conviene limitar sus comandos.
- El evento `rate_limit` ya informa el uso de la ventana de 5 h; falta usarlo para frenar (fase 6).
