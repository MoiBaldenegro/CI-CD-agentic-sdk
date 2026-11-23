# Troubleshooting

Busca el síntoma y sigue la causa. Casi todos los problemas se ven en el estado del issue, en el evento `publish` de la corrida o en el log del proceso.

## La fábrica no arranca

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| `ECONNREFUSED 127.0.0.1:5433` | Postgres no está levantado. | `pnpm db:up` y espera unos segundos. |
| `password authentication failed` | `DB_*` no coincide con el contenedor. | Alinea `.env` y `docker-compose.yml`, o recrea el volumen. |
| `EADDRINUSE :3010` | Otro proceso usa el puerto. | Cambia `PORT` o mata el proceso. |
| `Cannot find module 'lib/factory'` | No compilaste o faltan dependencias. | `pnpm install && pnpm build`. |
| Arranca pero no hay tablas | `DB_SYNCHRONIZE=false`. | Ponlo en `true` o aplica el esquema a mano. |
| Aviso de seguridad al arrancar | `HOST` no es localhost y `API_KEY` está vacía. | Define `API_KEY` o vuelve a `127.0.0.1`. |

## El dashboard carga pero no hay datos (401)

Definiste `API_KEY` y el navegador no la tiene. El dashboard la pide al abrir; si la rechazaste o cambiaste la clave, bórrala de `localStorage` y recarga. Por `curl`, envía `-H "x-api-key: …"`; en SSE, `?key=…`.

## El orquestador no hace nada

Revisa en este orden:

1. `GET /projects/:slug` → `autopilot` debe ser `true` y `phase` no debe ser `stopped`.
2. El proyecto debe tener `repository` (sin repo no hay autopilot).
3. Debe haber issues abiertos con `factory:ready` (o sin etiqueta de estado con `AUTO_TRIAGE=true`).
4. `GET /orchestrator` → si `pause` no es `null`, la cuota de Claude está alta; espera o usa OpenCode.
5. `GET /state` → cuota diaria agotada (`dailyRuns[slug].used >= limit`).
6. `pausedReason` → la fábrica pausó sola por inactividad o por falta de plan.
7. Fuerza un tick: `POST /orchestrator/tick`.

Si el tick devuelve `[]`, ya había otro tick corriendo; espera antes de volver a forzar uno.

## Un issue se quedó en `in-progress`

La corrida murió sin cerrar (proceso matado, reinicio). La fábrica lo recupera al arrancar o en el primer tick: pasa el issue a `ready`. Si el proceso sigue vivo pero colgado, cancela la corrida (`POST /runs/:id/cancel`) y fuerza un tick.

## Outcome `agent-unavailable`

El CLI no respondió o se quedó sin actividad durante `AGENT_IDLE_TIMEOUT_MS`.

| Causa | Comprobación | Solución |
| --- | --- | --- |
| No hay sesión iniciada | `claude` o `opencode` en la terminal | Inicia sesión una vez. |
| Binario no encontrado | `claude --version` / `opencode --version` | Define `CLAUDE_BIN` / `OPENCODE_BIN` con la ruta. |
| Proveedor caído o sin cuota | Ejecuta el CLI a mano | Espera; el agente descansa `AGENT_COOLDOWN_MS`. |
| Prompt enorme o modelo inexistente | Log del CLI | Ajusta `CLAUDE_MODEL` / `OPENCODE_MODEL`. |

Este outcome **no cuenta como intento** y el issue vuelve a `ready`.

## Outcome `failed`

La corrida no terminó bien: código de salida distinto de cero, error del CLI o timeout global.

- Mira el evento `error` y el final del stream.
- Si es timeout (`AGENT_TIMEOUT_MS`), divide el issue en partes más pequeñas.
- Si el modelo pide créditos, usa `CLAUDE_MODEL=sonnet` (entra en la suscripción) o revisa tu plan.
- Si el agente intentó una operación denegada (git de escritura, `gh`), reformula el issue: publicar es tarea de la fábrica.

## Outcome `tests-failed`

La verificación determinista falló antes de publicar. El issue vuelve a `ready` hasta `MAX_ATTEMPTS` y luego pasa a `needs-human`.

- Reproduce localmente: entra a `work-directory/<slug>` y corre el mismo comando que la fábrica (`pnpm test` si hay `pnpm-lock.yaml`, si no `npm test`).
- Si los tests necesitan variables, guárdalas con `PUT /projects/:slug/secrets/:name`.
- Si el proyecto no es Node, la verificación no lo soporta: ver [Limitaciones](#limitaciones-conocidas).

## Outcome `no-result`

El agente terminó pero no escribió `.factory/outbox/result.json`. Suele pasar si el prompt se interrumpió o el agente no siguió el contrato.

- Revisa el evento `result` y el texto final.
- Vuelve a `ready` hasta `MAX_ATTEMPTS`; luego `needs-human`.
- Si se repite, simplifica el issue o cambia de agente.

## Outcome `secrets`

El diff contiene un secreto y la fábrica **no publicó**. El issue pasa a `needs-human` con archivo y tipo (nunca el valor).

1. Abre el workspace y elimina el secreto del código.
2. Si el secreto era real, **rótalo**.
3. Mueve la variable al `.env` del proyecto (`PUT /projects/:slug/secrets/:name`).
4. Responde con `resume`.

Recuerda que el escaneo mira solo líneas agregadas del diff de la corrida, no todo el historial.

## Outcome `foreign-author`

El commit incluye autores distintos de la identidad de la fábrica. El issue pasa a `review`.

- Define `FACTORY_GIT_NAME` y `FACTORY_GIT_EMAIL` para que los commits sean consistentes.
- Revisa si el workspace traía commits de otra persona; decide si se conservan.
- Responde con instrucciones o cierra el issue.

## El agente se declara `blocked`

Es un resultado legítimo: falta un acceso, una decisión de producto o una dependencia. El issue pasa a `blocked` y espera tu respuesta. No lo reintentes a ciegas; añade la información que falta con `resume`.

## Bucle de `needs-human` por reintentos

Tras `MAX_ATTEMPTS` fallos recuperables (`failed`, `no-result`, `tests-failed`), la fábrica escala. Lee el comentario de la corrida: incluye el error y el resultado de la verificación. Corrige la causa (test, secreto, entorno) antes de responder.

## La CI abre issues `p0` en bucle

La fábrica abre **un** issue por workflow mientras siga abierto (marcador `<!-- factory-ci:… -->`). Si ves varios, es que se cerraron y volvieron a fallar. Arregla el workflow o el test; el issue de CI es trabajo normal y se puede ignorar con `factory:ignore` si no aplica.

## No aparecen commits

| Causa | Comprobación |
| --- | --- |
| El agente no cambió nada | Evento `publish` con `changed: false`. |
| Solo tocó archivos ignorados | `.factory/outbox/`, `.env`, `node_modules/` no se publican. |
| Push sin credenciales | `gh auth status`; la fábrica usa `gh` para el push. |
| Rama base distinta | El proyecto usa `main`; revisa `repository.baseBranch`. |
| Secretos detectados | Evento `publish` con `secrets`; no hubo push. |

## Error de sandbox: «está fuera de work-directory»

La ruta del proyecto o de un archivo resolvió fuera de `AGENT_WORK_ROOT`. Corrige el `directory` del proyecto: debe ser relativo y quedar dentro de `work-directory/`. No uses rutas absolutas ni `..`.

## Claude Code se pausa por cuota

Es esperado. `GET /orchestrator` muestra la ventana y el reinicio. Mientras tanto, los proyectos con `agent: opencode` siguen. Para cambiar un proyecto:

```bash
curl -X PATCH http://127.0.0.1:3010/projects/mi-api \
  -H "content-type: application/json" -d '{"agent": "opencode"}'
```

## OpenCode no se encuentra en Windows

Define `OPENCODE_BIN` con la ruta al `.exe`. La fábrica busca en `%APPDATA%\npm\node_modules\opencode-ai\bin`, `~/.opencode/bin` y `%LOCALAPPDATA%\opencode\bin`, pero una instalación distinta puede quedar fuera.

## Los tests de la fábrica no corren

Si ejecutas `pnpm test -- --runInBand`, pnpm interpreta el flag como patrón y no encuentra tests. Usa:

```bash
pnpm exec jest --runInBand
```

## Avisos de CRLF en Windows

`LF will be replaced by CRLF` es un aviso de git, no un error. No afecta a la fábrica. Si quieres silenciarlo, configura `core.autocrlf` en el repo.

## Limitaciones conocidas

- **Solo Node:** la verificación usa `npm`/`pnpm`. Un proyecto en Python, Go o Rust no tendrá verificación determinista (la corrida puede publicar sin tests).
- **Sin aislamiento de sistema operativo:** el agente corre con tus permisos. Para aislamiento fuerte, usa una VM o contenedor dedicado.
- **Un agente por proyecto:** no hay paralelismo dentro del mismo repositorio.
- **Postgres es el modo recomendado:** `PERSISTENCE=memory` permite pruebas y operación temporal, pero pierde el historial al reiniciar.
- **Sin reintento automático de push:** si el push falla, el outcome lo refleja y el issue se reintenta o escala.

Si nada de esto resuelve el problema, captura el `id` de la corrida, el evento `error`/`publish` y el log del proceso; con eso se reproduce.
