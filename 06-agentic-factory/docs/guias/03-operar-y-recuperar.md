# Operar y recuperar

Esta guía cubre el día a día: leer el estado, responder a la fábrica, pausar, cancelar, revisar una corrida y recuperar un proyecto que se quedó quieto.

## El dashboard

En <http://127.0.0.1:3010/> tienes:

| Zona | Qué muestra |
| --- | --- |
| Proyectos | Fase, autopilot, agente, cuota diaria y última corrida. |
| Bandeja «te necesitan» | Issues en `needs-human`, `review` o `blocked` de todos los proyectos. |
| Detalle de proyecto | Issues, corridas y secretos. |
| Corrida | Eventos en vivo: texto, herramientas, verificación y publicación. |
| Orquestador | Configuración efectiva y pausa por cuota. |

Si definiste `API_KEY`, el dashboard la pide una vez y la guarda en el navegador.

## Estado global por API

```bash
curl http://127.0.0.1:3010/state
curl http://127.0.0.1:3010/inbox
curl http://127.0.0.1:3010/orchestrator
```

`/state` devuelve proyectos con fase, autopilot, agente y consumo del día. `/inbox` devuelve los issues que esperan una persona, con proyecto, número, título y motivo. `/orchestrator` devuelve la configuración y la pausa por cuota (si la hay).

## La bandeja «te necesitan»

Un issue llega aquí cuando el agente pide una decisión (`needs-human`), cuando hay algo que revisar (`review`) o cuando se declara bloqueado (`blocked`). Tienes dos acciones:

### Responder y devolver a la cola

```bash
curl -X POST http://127.0.0.1:3010/projects/mi-api/issues/42/resume \
  -H "content-type: application/json" \
  -d '{"comment": "Usa la tabla existente; no crees otra migración."}'
```

El comentario es opcional. Se publica como comentario **humano** (sin el marcador de la fábrica) y el issue vuelve a `factory:ready`.

### Cerrar porque no se hace

```bash
curl -X POST http://127.0.0.1:3010/projects/mi-api/issues/42/close \
  -H "content-type: application/json" \
  -d '{"comment": "Lo hará otro equipo."}'
```

Comenta (opcional) y cierra el issue. La fábrica no lo retoma.

> La diferencia entre *resume* y *close* es la intención: resume significa «sigue, con esta información»; close significa «esto no se hace».

## Pausar y reanudar

```bash
# Pausar el proyecto (no se lanzan nuevas corridas)
curl -X POST http://127.0.0.1:3010/projects/mi-api/autopilot \
  -H "content-type: application/json" -d '{"enabled": false}'

# Reanudar
curl -X POST http://127.0.0.1:3010/projects/mi-api/autopilot \
  -H "content-type: application/json" -d '{"enabled": true}'
```

Pausar el proyecto impide lanzar nuevas corridas; las corridas que ya están en curso continúan hasta terminar.

La fábrica también pausa sola el autopilot y deja un `pausedReason` cuando:

- Las últimas `MAX_IDLE_RUNS` corridas terminaron `done` sin commit (posible bucle).
- El planner no propone trabajo en una fase que ya no abre seguimientos.

Revisa el motivo en `GET /projects/:slug` (`pausedReason`). Para reanudar, arregla la causa y vuelve a encender el autopilot.

## Cambiar de fase

```bash
curl -X PATCH http://127.0.0.1:3010/projects/mi-api \
  -H "content-type: application/json" -d '{"phase": "building"}'
```

Poner `stopped` apaga el autopilot. Poner otra fase con repositorio lo enciende (si no indicas `autopilot`). Las transiciones automáticas las hace la fábrica; una persona puede fijar cualquiera.

## Ver corridas y eventos

```bash
# Corridas del proyecto
curl http://127.0.0.1:3010/projects/mi-api/runs

# Una corrida
curl http://127.0.0.1:3010/runs/<uuid>

# Eventos guardados (paginación por seq)
curl "http://127.0.0.1:3010/runs/<uuid>/events?after=0"
```

Los eventos tienen un `kind`:

| Kind | Qué representa |
| --- | --- |
| `session` | Inicio de sesión del CLI (modelo e id). |
| `text` | Texto del agente. |
| `tool_call` / `tool_result` | Herramienta invocada y su salida. |
| `usage` | Tokens de entrada/salida. |
| `rate_limit` | Estado de la ventana de cuota. |
| `result` | Resultado final del agente. |
| `error` | Error del CLI. |
| `verify` | Resultado de la suite de tests de la fábrica. |
| `publish` | Commit, cambios, autores ajenos y secretos detectados. |

### Stream en vivo

```bash
curl -N "http://127.0.0.1:3010/runs/<uuid>/stream?after=0"
```

Si usas `API_KEY`, añade `&key=TU_CLAVE` (los SSE no permiten headers). El stream primero reproduce lo guardado y luego sigue en vivo hasta que la corrida termina.

## Cancelar una corrida

```bash
curl -X POST http://127.0.0.1:3010/runs/<uuid>/cancel
```

Aborta el proceso del agente y la ejecución termina como `failed`. `interrupted` se reserva para corridas detenidas por el apagado o reinicio del servidor. El issue se recupera en el siguiente tick (vuelve a `ready`), salvo que decidas pausar el proyecto antes.

Respuesta `202`:

```json
{ "cancelled": true }
```

Si la corrida no existe o ya no está en progreso, la API devuelve `404`.

## Lanzar una corrida manual

Para trabajo que no es un issue:

```bash
curl -X POST http://127.0.0.1:3010/projects/mi-api/runs \
  -H "content-type: application/json" \
  -d '{"prompt": "Revisa el README y corrige los enlaces roto.", "agent": "claude-code"}'
```

Devuelve `202` con la corrida creada; sigue su stream para ver el progreso. Una corrida manual no pasa por `ConcludeIssueRun`: no comenta ni cierra issues.

## Forzar un tick

```bash
curl -X POST http://127.0.0.1:3010/orchestrator/tick
```

Útil tras responder en la bandeja o cambiar el autopilot, para no esperar hasta 60 s. Devuelve un array de acciones; si ya hay un tick en curso, devuelve `[]`.

## Cuota diaria

Cada proyecto tiene un límite de `MAX_RUNS_PER_PROJECT_PER_DAY` corridas en una ventana móvil de 24 horas (20 por defecto). Al alcanzarlo, el proyecto espera hasta `freesAt`, calculado desde la corrida que dejó el contador en el límite. El consumo se ve en `/state`. No es una cuota de tokens: cuenta corridas.

## Pausa por cuota de Claude

Si la ventana de suscripción de Claude supera `RATE_LIMIT_PAUSE_AT` (0.9), la fábrica deja de lanzar corridas de Claude Code y sigue con OpenCode. `/orchestrator` muestra la pausa:

```json
{
  "config": { "…": "…" },
  "pause": "Ventana de Claude al 93%; pausa hasta 2026-11-22T20:20:27.293Z"
}
```

`pause` es `null` o un texto con el motivo. La pausa también se activa si el estado de la ventana no es `allowed`/`allowed_warning`. Si `resetsAt` falta o ya pasó, no hay pausa.

La pausa se libera sola al reiniciarse la ventana. No hace falta reiniciar el servicio.

## Vigilancia de CI

Cada 5 minutos la fábrica revisa los workflows de la rama base. Si uno falla, abre un issue `p0` (una sola vez por workflow mientras siga abierto) con un marcador que evita duplicados. No cierra el issue automáticamente: cuando la CI vuelve a verde, puedes cerrarlo tú o dejar que el flujo normal lo resuelva.

## Recuperar un proyecto atascado

| Síntoma | Qué mirar | Acción |
| --- | --- | --- |
| Nada se mueve | `/state`, `pausedReason`, `/orchestrator` | Reanudar autopilot, esperar cuota o corregir la causa. |
| Issue en `in-progress` para siempre | Corrida `running` en Postgres | Al reiniciar, la fábrica la marca `interrupted` y devuelve el issue a `ready`. |
| Issue en `needs-human` | Comentario del agente en el issue | Responder con `resume` o cerrar. |
| Issue en `review` | Evento `publish` con `foreignAuthors` | Revisar el commit; responder con instrucciones o cerrar. |
| Corrida `agent-unavailable` | Log del CLI, `claude`/`opencode` | Verificar login y proveedor; el agente descansa `AGENT_COOLDOWN_MS`. |
| Bucle de corridas sin cambios | `pausedReason` por inactividad | Revisar el issue; reformularlo o cerrarlo. |
| Error de rutas | Log `está fuera de …work-directory` | Corregir el `directory` del proyecto; nunca debe salir de la raíz. |

## Reinicio seguro

Al arrancar, la fábrica:

1. Marca como `interrupted` las corridas que quedaron `running`.
2. Espera 2 s.
3. Empieza a tickear.

No hay trabajo que se pierda en Postgres, pero **sí** se pierde una corrida en curso: el proceso del agente muere con el servicio. Si necesitas reiniciar, pausa primero el autopilot y espera a que no haya corridas.

## Logs

La fábrica escribe en stdout. Los mensajes útiles:

- `persistence=… defaultAgent=…` al arrancar.
- `claude -p cwd=… model=… chars=…` / `opencode run …` al lanzar.
- `N corridas marcadas como interrupted` al recuperar.
- Errores de `gh`, de verificación y de publicación en el evento `error`/`publish` de la corrida.

Si corres con `pnpm start`, redirige la salida a un archivo para conservarla. En producción, usa un supervisor (systemd, NSSM, PM2) para reiniciar el proceso si cae.
