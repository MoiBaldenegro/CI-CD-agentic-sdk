# Fase 2 · GitHub como estado

**Objetivo:** que cada proyecto sea un repo de GitHub y que la fábrica trabaje sola sobre sus
issues. Toma uno, lo resuelve en una sesión efímera, publica en `main`, lo cierra y abre la siguiente acción.

**Criterio de salida:** con 3 issues creados a mano, la fábrica los resuelve y genera el siguiente sin intervención.

## Qué se construyó

| Pieza | Archivo | Qué hace |
| --- | --- | --- |
| Entorno git/gh | `src/modules/bounded/factory/infrastructure/github/gh-exec.ts` | Credenciales vía `gh auth git-credential` sin tocar tu config global. Identidad fija con `GIT_AUTHOR_*` y `GIT_COMMITTER_*`. Sin prompts interactivos. Copiado de `05` (sin modificar `05`) |
| Clon y publicación | `src/modules/bounded/factory/infrastructure/github/gh-cli-repository-host.ts` | `ensureRepository`, `sync` (clon igual a `origin/main` y limpio), `publish` (commit, integración si el agente cambió de rama, push y detección de autores ajenos) |
| Issues | `src/modules/bounded/factory/infrastructure/github/gh-cli-issue-tracker.ts` | Etiquetas, listar, cambiar estado (deja una sola `factory:*`), comentar, cerrar y crear, todo con `gh` |
| Protocolo con el agente | `libs/factory/src/core/domain/services/IssueAgentProtocol.ts` y `IssueBacklogProtocol.ts` | Prompt del issue, validación de `result.json`, orden de prioridad y planificación de nuevos issues (sin duplicados y con tope) |
| Orquestador | `libs/factory/src/core/application/use-cases/orchestrator/` + `src/modules/bounded/factory/infrastructure/orchestrator/orchestrator.scheduler.ts` | Polling, recuperación tras reinicio, frenos y cierre de cada issue según el resultado |
| Corridas | `libs/factory/src/core/domain/services/RunExecutionService.ts` | `launch()`: sincroniza antes, publica después (solo si salió bien) y emite un evento `publish` |

### Etiquetas que crea en cada repo

- `factory:ready`, `factory:in-progress`, `factory:needs-human`, `factory:review`, `factory:blocked`
- `type:feature|bug|docs|chore`
- `priority:p0..p3`

### Ciclo de un issue

```mermaid
stateDiagram-v2
  [*] --> ready: humano o la fábrica lo crea
  ready --> in_progress: orquestador lo toma
  in_progress --> cerrado: result done + push
  in_progress --> needs_human: result needs-human
  in_progress --> blocked: result blocked
  in_progress --> review: falla, sin result.json o autor ajeno
  needs_human --> ready: humano resuelve y re-etiqueta
  blocked --> ready: dependencia resuelta
  review --> ready: humano revisa
  cerrado --> [*]
  cerrado --> ready: abre los siguientes (máx. 3)
```

### Contrato con el agente

El agente **no** hace commit, push, issues ni PRs; eso lo hace la fábrica. Al terminar escribe
`.factory/outbox/result.json`, que está en `.gitignore`:

```json
{
  "status": "done | needs-human | blocked",
  "summary": "qué hizo",
  "humanRequest": "solo si needs-human",
  "nextIssues": [{ "title": "", "body": "", "type": "feature", "priority": "p2" }]
}
```

Para reforzarlo, Claude Code ya no tiene `Bash(git:*)`: solo `git status`, `diff`, `log` y `show`.

### Decisiones

- **Solo se publica una corrida exitosa.** Si falla, sus cambios se descartan en la siguiente
  sincronización y el issue queda en `review` con el error.
- **La fábrica firma los commits.** Si aparece un commit con otra identidad, el issue va a `review`
  en lugar de cerrarse.
- **Frenos contra el bucle infinito:**
  - hasta 3 issues nuevos por cierre;
  - tope de issues abiertos (`MAX_OPEN_ISSUES`);
  - tope de corridas por día (`MAX_RUNS_PER_PROJECT_PER_DAY`);
  - pausa global con `RATE_LIMIT_PAUSE_AT`, que lee el último evento `rate_limit` de Claude Code.
- **Recuperación tras reinicio:** al arrancar, los issues que quedaron en `in-progress` vuelven a `ready` con un comentario.
- **El autopilot es por proyecto y empieza apagado.** Se enciende con `POST /projects/:slug/autopilot`.

## Configuración nueva (`.env`)

| Variable | Defecto | Uso |
| --- | --- | --- |
| `FACTORY_GITHUB` | `true` | `false` crea los proyectos solo locales |
| `GITHUB_OWNER` | usuario de `gh` | Dueño de los repos nuevos |
| `FACTORY_GIT_NAME` / `FACTORY_GIT_EMAIL` | `git config --global` | Identidad de los commits |
| `ORCHESTRATOR_ENABLED` | `true` | Apaga el bucle |
| `POLL_INTERVAL_MS` | `60000` | Cada cuánto revisa issues |
| `MAX_CONCURRENT_RUNS` | `1` | Corridas simultáneas en toda la fábrica |
| `MAX_RUNS_PER_PROJECT_PER_DAY` | `20` | Tope diario por proyecto |
| `MAX_OPEN_ISSUES` | `20` | No abre más issues si el repo ya tiene estos abiertos |
| `RATE_LIMIT_PAUSE_AT` | `0.9` | Pausa al 90 % de la ventana de 5 h |

## Pruebas

- `libs/factory/src/core/domain/services/tests/IssueAgentProtocol.spec.ts` e `IssueBacklogProtocol.spec.ts`: prioridad, prompt, validación de `result.json`, duplicados y tope.
- `src/modules/bounded/factory/infrastructure/github/tests/gh-cli-repository-host.spec.ts`: contra un repo bare local. Cubre clon vacío, publicación con
  identidad forzada, descarte de restos, sin cambios no hay push, y que si el agente cambia de
  rama se integre a `main` y se detecte el autor ajeno.

## Prueba de salida (E2E) — ✅ cumplida (2026-11-19)

Repo privado `MoiBaldenegro/fabrica-fase-2-demo`, creado por la fábrica, con 3 issues hechos a mano
para una CLI `calc` en Node:

| Issue | Agente | Resultado |
| --- | --- | --- |
| #1 Estructura base | Claude Code (Fable 5.2) | ❌ El modelo por defecto del CLI pide créditos aparte. La fábrica dejó el issue en `review` con el error, que es el camino de fallo esperado |
| #1 (reintento) | Claude Code (sonnet) | ✅ Commit `2f6bae4`, cerrado; propuso #4 y #5 |
| #4, #5 | — | Duplicados de #2 y #3 (ver defectos). Se cerraron a mano |
| #2 Suma y resta | OpenCode | ✅ Commit `dab0ad3`, 4 tests |
| #3 CLI | OpenCode | ✅ Commit `e056101`, 11 tests; **propuso por su cuenta el #6** |
| #6 mul/div (lo creó la fábrica) | OpenCode | ✅ Commit `2ebc05d`, 19 tests; no propuso más, así que el bucle se detuvo solo |

Todos los commits van firmados con la identidad de la fábrica y `npm test` da 19/19 en el repo.
Durante la prueba, la ventana de 5 h de Claude llegó al 99 %. El orquestador pausó los proyectos
con Claude Code y siguió con OpenCode.

### Defectos encontrados y corregidos en la prueba

1. **El modelo por defecto del CLI no entra en la suscripción.** Ahora `CLAUDE_MODEL=sonnet` es el valor por defecto en `.env.example`.
2. **Un rechazo propio de un modelo pausaba toda la fábrica hasta el 1 de diciembre.** Ahora la pausa
   solo considera ventanas conocidas (`five_hour`, `seven_day`…).
3. **La pausa de Claude frenaba también a OpenCode.** Ahora solo frena a los proyectos cuyo agente es `claude-code`.
4. **El agente proponía issues que ya existían con otras palabras.** El prompt ahora lista los
   issues abiertos y le pide no repetirlos. Después del cambio no hubo duplicados (#3 → #6).
5. Se agregó `PATCH /projects/:slug` `{autopilot?, agent?}` para cambiar el agente de un proyecto.

## Pendiente para fases siguientes

- Fase 3: probar a fondo la pausa humana. Hoy el estado ya existe, pero falta detectar la
  respuesta del humano en los comentarios sin que tenga que re-etiquetar.
- Recortar los permisos de bash de OpenCode, que todavía puede usar `git commit` dentro del proyecto.
  La fábrica lo integra igual, pero no debería.
- Webhooks en lugar de polling cuando haya un endpoint público.
