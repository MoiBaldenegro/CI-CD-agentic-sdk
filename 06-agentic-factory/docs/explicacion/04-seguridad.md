# Seguridad

La fábrica ejecuta código generado por un modelo sobre tu máquina y publica en tu repositorio. Este documento describe las barreras que limitan ese poder y qué **no** cubren.

## Modelo de amenaza

| Riesgo | Mitigación principal |
| --- | --- |
| El agente edita o borra fuera del proyecto | Sandbox de rutas en `work-directory/`. |
| El agente reescribe la historia o manipula GitHub | Permisos de herramientas: git de escritura y `gh` denegados. |
| Se filtran credenciales en un commit | `.env` ignorado + escaneo de secretos del diff. |
| Un tercero usa la API o el dashboard | `API_KEY` con comparación en tiempo constante. |
| El agente atribuye commits a otra identidad | Identidad git forzada y detección de autores ajenos. |
| Un agente colgado consume recursos | Timeout global, timeout de inactividad y cancelación. |
| El modelo cobra por token sin querer | Claude Code se lanza sin claves de API, usando la suscripción. |

## Sandbox del workspace

Todo proyecto vive dentro de `AGENT_WORK_ROOT` (`work-directory/`). `FsProjectWorkspace` resuelve cada ruta con `resolveInside`:

- Resuelve la ruta contra la raíz y calcula la ruta relativa.
- Rechaza la raíz misma, cualquier `..` que salga y rutas absolutas.
- Lanza un error explícito: `"…" está fuera de …/work-directory`.

Esto aplica a la carpeta del proyecto, a los archivos `.factory/` y a los archivos de lectura/escritura. El agente recibe como `cwd` una ruta ya validada.

Además, el workspace escribe en el `.gitignore` del proyecto las entradas de `FACTORY_IGNORES`:

```
.factory/outbox/
.env
.env.local
node_modules/
```

Así `result.json` y los secretos no entran en el commit aunque el agente haga `git add -A` (la fábrica es quien hace el commit, pero el ignore protege el diff).

## Permisos del agente

La fábrica no confía en que el agente “se porte bien”: le quita las capacidades peligrosas.

### Claude Code

Se lanza con una sesión efímera y aislada:

- `--no-session-persistence`: no guarda sesión; la memoria está en `.factory/`.
- `--setting-sources ""` y `--strict-mcp-config`: ignora la configuración y los MCP del usuario.
- `--permission-mode acceptEdits` y `--permission-prompts none`: puede editar archivos, pero cualquier permiso no concedido se deniega solo (no hay humano para aprobar).
- `--append-system-prompt` con las instrucciones de la fábrica.
- `--allowedTools` y `--disallowedTools` configurables por entorno.

Por defecto se permite shell (incluido PowerShell en Windows) y se deniegan las operaciones que cambian historia o remotos: `git commit`, `push`, `checkout`, `switch`, `reset`, `rebase`, `merge`, `remote`, `config`, además de `gh` y borrados destructivos como `rm -rf /`. El agente puede leer git y correr tests; **publicar es tarea de la fábrica**.

Las credenciales de API se eliminan del entorno del hijo (`ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`) para forzar el uso de la suscripción y no generar cobros por token.

### OpenCode

Se lanza con `opencode run --format json` y configuración inyectada por entorno:

- `permission.external_directory = "deny"`: no puede salir del proyecto.
- `permission.bash` con reglas glob: todo permitido salvo `git commit/push/pull/fetch/checkout/switch/branch/reset/rebase/merge/remote/config/tag` y `gh *`.
- Las instrucciones de sistema van en un `AGENTS.md` temporal **fuera** del proyecto, que se borra al terminar.

### Límites de tiempo

| Límite | Variable | Efecto |
| --- | --- | --- |
| Tiempo total | `AGENT_TIMEOUT_MS` (30 min) | Mata el proceso y marca la corrida como fallida. |
| Inactividad | `AGENT_IDLE_TIMEOUT_MS` (10 min) | Sin eventos durante ese tiempo, se considera *stalled* → `agent-unavailable`. |
| Cancelación | `POST /runs/:id/cancel` | Aborta el proceso y termina la corrida como `failed`; `interrupted` se reserva para reinicios. |

## Secretos del proyecto

Cada proyecto puede tener un `.env` en su carpeta. Se crea con permisos `0600` cuando se escribe por la API y se lee para:

1. Inyectarlo como variables de entorno al verificar los tests.
2. Comparar sus valores contra el diff antes de publicar.

El escaneo (`scanDiff`) revisa **solo líneas agregadas** del diff y detecta:

- Tokens de GitHub (`ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, `github_pat_`).
- Claves de Anthropic (`sk-ant-…`).
- Claves de OpenAI (`sk-…`, `sk-proj-…`).
- Claves de AWS (`AKIA…`, `ASIA…`).
- Tokens de Slack (`xox…`).
- Claves de Stripe (`sk_live_…`, `rk_live_…`).
- Claves de Google (`AIza…`).
- Claves privadas PEM.
- Cualquier valor real del `.env` del proyecto (longitud ≥ 8).

Si encuentra algo, **no publica**, no devuelve el valor y marca el issue como `needs-human` con el archivo y el tipo. El mensaje nunca incluye el secreto.

> El escaneo es una red de seguridad, no una garantía. Un secreto ofuscado, partido en varias líneas o codificado puede pasar. Revisa los diffs de proyectos sensibles.

## Identidad de los commits

La fábrica no usa la identidad global del usuario para atribuir trabajo. `factoryGitIdentity()` toma `FACTORY_GIT_NAME` y `FACTORY_GIT_EMAIL`; si faltan, cae en la configuración global de git. `ghGitEnv()` fija `GIT_AUTHOR_*` y `GIT_COMMITTER_*` y obtiene credenciales de `gh` para el push.

Antes de publicar se comparan los autores y committers del diff contra la identidad de la fábrica. Si aparece otro autor, el outcome es `foreign-author` y el issue pasa a `review` para que una persona decida. Así se detecta que el agente usó una identidad distinta o que el workspace traía commits ajenos.

## Acceso a la API

Si `API_KEY` está definida:

- Los endpoints exigen el header `x-api-key`.
- Los streams SSE aceptan además `?key=…` porque `EventSource` no permite headers.
- La comparación usa SHA-256 y `timingSafeEqual` para evitar filtraciones por tiempo.

El HTML del dashboard (`GET /`) es público por diseño: no contiene datos, solo el esqueleto; los datos se piden a la API y pasan por el guard. Si `API_KEY` está vacía, **todo** queda abierto. `main.ts` avisa cuando `HOST` no es localhost y no hay `API_KEY`.

Recomendación: deja `HOST=127.0.0.1` y define `API_KEY` si vas a exponer la API en red.

## Publicación en GitHub

Antes de hacer push, la fábrica:

1. Hace `git add -A` y commit con la identidad de la fábrica.
2. Si el workspace está en otra rama, la fusiona en la rama base.
3. Calcula el diff contra el SHA inicial.
4. Escanea secretos y detecta autores ajenos.
5. Solo entonces hace push.

Un fallo en cualquiera de esos pasos se traduce en un outcome y **no** en un push parcial silencioso. Los detalles del pipeline están en [Arquitectura](02-arquitectura.md#el-pipeline-de-una-corrida).

## Qué queda fuera del modelo

- **Aislamiento de proceso:** el agente corre como tu usuario; no hay contenedor ni sandbox del sistema operativo. Un comando permitido puede, en teoría, tocar archivos fuera del proyecto si el CLI lo permite. La barrera de rutas protege las rutas que la fábrica resuelve, no las que el agente inventa con rutas absolutas en un shell permitido.
- **Contenido del repositorio:** un `package.json` malicioso puede ejecutar scripts al instalar o testear. La verificación corre con tus permisos.
- **Confianza en el modelo:** las instrucciones del prompt no son un control de seguridad; los permisos sí.
- **Secretos ya presentes en el repo:** el escaneo mira el diff de la corrida, no el historial completo.

Si necesitas aislamiento fuerte, ejecuta la fábrica en una máquina virtual o contenedor dedicado y limita el acceso de `gh` al repositorio de trabajo.
