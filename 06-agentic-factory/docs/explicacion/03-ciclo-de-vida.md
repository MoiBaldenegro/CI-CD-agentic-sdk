# Ciclo de vida

Este documento describe las reglas exactas de estado: fases del proyecto, estados de un issue, estados de una corrida y cómo el orquestador decide qué hacer en cada tick.

## Fases del proyecto

```mermaid
stateDiagram-v2
  [*] --> discovery
  discovery --> planning: el issue de discovery termina
  planning --> building: hay trabajo que construir
  planning --> maintenance: checklist de producción completo
  building --> maintenance: checklist de producción completo
  maintenance --> maintenance: solo mantenimiento
  stopped --> stopped: detenido por una persona
  discovery --> stopped: persona
  planning --> stopped: persona
  building --> stopped: persona
  maintenance --> stopped: persona
  stopped --> discovery: persona
  stopped --> planning: persona
  stopped --> building: persona
  stopped --> maintenance: persona
```

| Fase | Qué ocurre | Abre issues de seguimiento |
| --- | --- | --- |
| `discovery` | Un agente de descubrimiento entiende el problema y propone el plan. | Sí (rol discovery) |
| `planning` | El planificador descompone el plan en issues y decide si ya es producción. | Sí (rol planner) |
| `building` | Los constructores ejecutan issues. | Sí (rol constructor) |
| `maintenance` | Solo se atienden issues nuevos o de CI; no se generan planes nuevos. | No |
| `stopped` | Nada se ejecuta. | No |

Una persona puede fijar cualquier fase. Las transiciones automáticas son solo las del diagrama: `discovery → planning`, `planning → building | maintenance`, `building → maintenance`.

### Autopilot y fase

- Activar autopilot exige que el proyecto tenga repositorio.
- Poner la fase en `stopped` apaga el autopilot.
- Poner una fase distinta de `stopped` con repositorio y sin indicar autopilot explícitamente lo enciende.
- `stopped` no puede tener autopilot encendido.

## Estados de un issue

Un issue lleva **una sola** etiqueta `factory:*` de estado a la vez (salvo `factory:ignore`, que lo excluye). El resto de etiquetas son de rol (`role:*`), tipo (`type:*`) y prioridad (`priority:*`).

```mermaid
stateDiagram-v2
  [*] --> ready: triage automático o persona
  ready --> in_progress: el orquestador lo toma
  in_progress --> ready: recuperación, reintento o agente no disponible
  in_progress --> needs_human: falta una decisión humana o hay secretos
  in_progress --> review: el commit tiene autores ajenos
  in_progress --> blocked: el agente se declara bloqueado
  in_progress --> closed: terminado
  needs_human --> ready: la persona responde
  needs_human --> closed: la persona lo cierra
  review --> ready: la persona responde
  review --> closed: la persona lo cierra
  blocked --> ready: la persona responde
  blocked --> closed: la persona lo cierra
  ready --> ignore: la persona lo ignora
  ignore --> [*]
  closed --> [*]
```

| Estado | Significado |
| --- | --- |
| `factory:ready` | Listo para que el orquestador lo tome. |
| `factory:in-progress` | Hay una corrida en curso o quedó colgado. |
| `factory:needs-human` | La fábrica necesita una respuesta o decisión. |
| `factory:review` | Hay algo que una persona debe revisar antes de continuar. |
| `factory:blocked` | El agente no puede avanzar sin intervención. |
| `factory:ignore` | Excluido del backlog. |

### Roles

| Etiqueta | Rol | Seguimientos máximos por corrida |
| --- | --- | --- |
| *(ninguna)* | `constructor` | 3 |
| `role:discovery` | `discovery` | 1 |
| `role:planner` | `planner` | 10 |

## Estados y outcomes de una corrida

```mermaid
stateDiagram-v2
  [*] --> running
  running --> succeeded
  running --> failed
  running --> interrupted
  succeeded --> [*]
  failed --> [*]
  interrupted --> [*]
```

`RunStatus` es el estado técnico. El **outcome** es la interpretación de negocio y es lo que decide el futuro del issue:

| Outcome | Causa | Efecto sobre el issue |
| --- | --- | --- |
| `done` | El agente terminó, los tests pasaron y publicó. | Se cierra. |
| `needs-human` | `result.json` pide ayuda. | Pasa a `needs-human`. |
| `blocked` | `result.json` se declara bloqueado. | Pasa a `blocked`. |
| `failed` | La corrida no terminó bien. | Reintento o `needs-human`. |
| `no-result` | El agente no dejó `result.json`. | Reintento o `needs-human`. |
| `tests-failed` | La verificación determinista falló. | Reintento o `needs-human`. |
| `foreign-author` | El diff tiene autores que no son la fábrica. | Pasa a `review`. |
| `secrets` | El escaneo encontró secretos en el diff. | Pasa a `needs-human`. |
| `agent-unavailable` | El agente dejó de responder (*stalled*) durante la corrida. | Vuelve a `ready` sin contar intento. |

### Reintentos

Los outcomes recuperables son `failed`, `no-result` y `tests-failed`. La fábrica cuenta los fallos recuperables **consecutivos** desde el inicio de la cadena; si son menos que `MAX_ATTEMPTS` (2 por defecto), el issue vuelve a `ready`. Al superarlos, se escala a `needs-human` con el detalle del fallo. `agent-unavailable` no cuenta como intento y no escala.

## El tick del orquestador

`OrchestratorScheduler` corre cada `POLL_INTERVAL_MS` (60 s). Al arrancar:

1. Marca como `interrupted` cualquier corrida que quedó `running` de un proceso anterior.
2. Espera 2 s y dispara el primer tick.

Cada tick ejecuta esta secuencia:

```mermaid
flowchart TD
  T[Inicio del tick] --> BUSY{¿Tick en curso?}
  BUSY -->|sí| OUT[Salir]
  BUSY -->|no| RL[Calcular pausa por cuota]
  RL --> ORDER[Ordenar proyectos en autopilot<br/>por más tiempo sin correr]
  ORDER --> LOOP[Para cada proyecto]
  LOOP --> LABELS[Asegurar etiquetas]
  LABELS --> OPEN[Leer issues abiertos]
  OPEN --> REC[Recuperar in-progress huérfanos]
  REC --> ANSWER[Devolver a ready los respondidos]
  ANSWER --> TRIAGE[Triaje de issues sin estado]
  TRIAGE --> CI[Vigilar CI cada 5 min]
  CI --> PICK[Elegir siguiente ready]
  PICK --> HAS{¿Hay issue?}
  HAS -->|no| PLAN{¿Fase building sin trabajo?}
  PLAN -->|sí| CREATE[Crear issue de planificación]
  PLAN -->|no| LOOP
  HAS -->|sí| GATE{¿Puede lanzar?}
  GATE -->|no| LOOP
  GATE -->|sí| RUN[Lanzar corrida]
  RUN --> LOOP
  LOOP --> OUT
```

### Selección del siguiente issue

Se consideran issues abiertos con `factory:ready`, excluyendo `factory:ignore`. El orden es por prioridad (`p0` antes que `p3`) y, a igualdad, por el más antiguo. Un proyecto sin issues listos pero en `building` y sin trabajo activo recibe un issue de planificación con rol `planner` para proponer el siguiente paso.

### Cuándo **no** se lanza una corrida

| Bloqueo | Condición |
| --- | --- |
| Proyecto ocupado | Ya tiene una corrida `running` o está en el conjunto de proyectos en vuelo. |
| Concurrencia global | Se alcanzó `MAX_CONCURRENT_RUNS`. |
| Cuota diaria | Se alcanzó `MAX_RUNS_PER_PROJECT_PER_DAY` para ese proyecto. |
| Pausa de Claude | La cuota de Claude está por encima de `RATE_LIMIT_PAUSE_AT` y el agente elegido es Claude Code. |
| Cooldown del agente | Ese tipo de agente (Claude Code u OpenCode) quedó no disponible hace menos de `AGENT_COOLDOWN_MS`. Es global por tipo de agente, no por proyecto. |
| Proyecto detenido | Fase `stopped` o autopilot apagado. |
| Sin repositorio | El proyecto no tiene repositorio configurado. |

## Conclusión de un issue

Cuando una corrida termina, `ConcludeIssueRun` decide en este orden:

```mermaid
flowchart TD
  F[Corrida terminada] --> AU{¿Agente no disponible?}
  AU -->|sí| READY[Issue a ready, sin intento]
  AU -->|no| CLS{Clasificar fallo}
  CLS -->|corrida fallida| FAILED[failed]
  CLS -->|tests rojos| TESTS[tests-failed]
  CLS -->|sin result.json| NORES[no-result]
  CLS -->|ok| RESULT[Leer result.json]
  FAILED --> RETRY{¿Intentos < MAX_ATTEMPTS?}
  TESTS --> RETRY
  NORES --> RETRY
  RETRY -->|sí| READY
  RETRY -->|no| HUMAN[needs-human]
  RESULT --> SECRETS{¿Secretos?}
  SECRETS -->|sí| HUMAN
  SECRETS -->|no| FOREIGN{¿Autores ajenos?}
  FOREIGN -->|sí| REVIEW[review]
  FOREIGN -->|no| STATUS{status}
  STATUS -->|needs-human| HUMAN
  STATUS -->|blocked| BLOCKED[blocked]
  STATUS -->|done| DONE[Comentar y cerrar]
```

Después de un `done`, según la fase y el rol:

- **Discovery en `discovery`:** se cierra y el proyecto pasa a `planning`.
- **Planner:** si `productionReady` y el checklist de producción se cumple, el proyecto pasa a `maintenance`. Si no, se abre un `p0` de corrección y el proyecto pasa a `building`. Si el planner no propone trabajo y la fase permite seguimientos, se pausa el autopilot con el motivo.
- **Constructor en `building`:** se cierran los issues propuestos en `nextIssues` (hasta 3) y el proyecto sigue en `building`.

Los issues de seguimiento se deduplican por título normalizado y respetan `MAX_OPEN_ISSUES`.

### Guardia de inactividad

Si las últimas `MAX_IDLE_RUNS` corridas (3 por defecto) terminaron `done` **sin commit** (`commitSha` nulo), la fábrica entiende que el proyecto no avanza y pausa el autopilot con un motivo explícito.

## Vigilancia de CI

Cada 5 minutos, por proyecto con repositorio, la fábrica consulta los workflows fallidos de la rama base. Por cada workflow rojo abre **un** issue `p0` con etiquetas de bug y un marcador `<!-- factory-ci:<workflow> -->` que evita duplicados mientras siga abierto. El issue entra en la cola normal como cualquier otro.

## Pausa por cuota de Claude

`GetRateLimitPause` lee el último evento de rate limit persistido. Si la utilización de la ventana alcanza `RATE_LIMIT_PAUSE_AT` (0.9 por defecto) y la ventana no ha reiniciado, la fábrica deja de lanzar corridas **de Claude Code**. Los proyectos con OpenCode siguen funcionando. La pausa se libera sola cuando la ventana se reinicia.

## Intervención humana

| Acción | Efecto |
| --- | --- |
| Responder en la bandeja | Publica un comentario humano y devuelve el issue a `ready`. |
| Cerrar desde la bandeja | Comenta (opcional) y cierra el issue; no se retoma. |
| Pausar | Apaga autopilot; no se lanzan nuevas corridas y las activas continúan hasta terminar. |
| Reanudar | Enciende autopilot y el siguiente tick retoma. |
| Cancelar una corrida | Aborta el proceso del agente y termina la corrida como `failed`; `interrupted` se usa al reiniciar el servidor. |
| Cambiar de fase | Aplica las reglas de autopilot descritas arriba. |

Continúa con [Seguridad](04-seguridad.md) para entender las garantías que rodean estas transiciones.
