# Conceptos

La fábrica agéntica es un servicio que convierte un repositorio de GitHub en un proyecto que se construye y se mantiene solo. Tú describes el trabajo como *issues*; la fábrica lanza agentes de IA efímeros que lo ejecutan, verifica los tests y publica el resultado en GitHub. Tú revisas, respondes y decides.

No es un chat ni un IDE: es un **orquestador** que decide *qué* hacer, *cuándo* hacerlo y *quién* lo hace, y deja el estado en GitHub como fuente de verdad.

## El modelo mental en una frase

> GitHub guarda el trabajo; Postgres guarda la memoria de ejecución; el disco guarda el workspace; el agente solo es una sesión temporal que pasa por ahí.

## Actores

```mermaid
flowchart LR
  H[Persona] -->|issues, respuestas, pausas| GH[(GitHub)]
  F[Fábrica] -->|lee y escribe issues, commits, PRs| GH
  F -->|lanza y observa| A[Sesión de agente]
  A -->|edita código, corre tests| W[Workspace en disco]
  A -->|deja result.json| W
  F -->|persiste proyectos, corridas, eventos| DB[(Postgres)]
  H -->|dashboard y API| F
```

| Actor | Rol |
| --- | --- |
| **Persona** | Crea issues, responde cuando la fábrica pide ayuda, pausa o reanuda, cierra lo que no quiere. |
| **Fábrica** | Servicio NestJS que decide y orquesta. No escribe código: delega en el agente. |
| **Agente** | Una sesión de Claude Code u OpenCode. Vive minutos, edita archivos y termina. No tiene estado propio. |
| **GitHub** | Fuente de verdad del trabajo: issues, etiquetas, comentarios, commits y ramas. |
| **Postgres** | Historial de proyectos, corridas y eventos para el dashboard y la recuperación. |
| **Workspace** | Copia local del repositorio en `work-directory/`, aislada por proyecto. |

## Las tres piezas de estado

La fábrica separa deliberadamente tres estados que suelen confundirse:

1. **El trabajo** vive en los issues de GitHub. Un issue abierto con `factory:ready` es trabajo pendiente; cerrado, terminado o descartado.
2. **La ejecución** vive en Postgres. Cada intento de un agente es una *corrida* (`run`) con su estado, coste y eventos.
3. **La memoria del proyecto** vive en el workspace, en archivos `.factory/` que el agente lee y escribe entre corridas: qué se hizo, qué falta y en qué fase está el proyecto.

Si el servicio se cae, GitHub conserva el trabajo y Postgres conserva las corridas. Al arrancar, la fábrica marca las corridas colgadas como `interrupted` y retoma desde el estado de los issues.

## Conceptos que hay que conocer

### Proyecto
Un repositorio más su configuración: slug, carpeta local, fase, agente preferido y si está en *autopilot*. Se identifica por su `slug` en la API.

### Fase
El momento del proyecto: `discovery` (entender), `planning` (planificar), `building` (construir), `maintenance` (mantener) o `stopped` (detenido). Determina qué roles trabajan y si se abren issues de seguimiento. Ver [Ciclo de vida](03-ciclo-de-vida.md).

### Issue
La unidad de trabajo. La fábrica usa **etiquetas** para saber su estado (`factory:*`) y su rol (`role:*`). Sin etiqueta de rol, el issue lo ejecuta un *constructor*.

### Corrida (`run`)
Una ejecución concreta de un agente sobre un issue (o un prompt manual). Tiene estado (`running`, `succeeded`, `failed`, `interrupted`) y un *outcome* de negocio (`done`, `needs-human`, `blocked`, `failed`, `no-result`, `tests-failed`, `foreign-author`, `secrets`, `agent-unavailable`).

### Resultado (`result.json`)
El contrato de salida del agente. Al terminar, escribe `.factory/outbox/result.json` con `status`, `summary`, `humanRequest`, `productionReady` y `nextIssues`. La fábrica lo lee, lo borra y actúa en consecuencia.

### Autopilot
Si está activo, la fábrica toma issues `factory:ready` y los ejecuta sin que nadie pulse un botón. Si está apagado, el proyecto queda en pausa pero conserva su estado.

### Bandeja («te necesitan»)
La lista de issues en `factory:needs-human`, `factory:review` o `factory:blocked` de todos los proyectos. Es donde la persona responde o cierra.

## Qué hace y qué no hace

**Hace:**
- Detecta issues listos y elige el siguiente con fairness entre proyectos.
- Lanza una sesión de agente con instrucciones por rol.
- Verifica tests de forma determinista antes de publicar.
- Hace commit, escanea secretos y publica en GitHub.
- Interpreta el resultado, comenta el issue, lo cierra o lo devuelve a la cola.
- Abre issues de seguimiento y, en `discovery`, pasa a `planning`.
- Vigila la CI de la rama base y abre un `p0` si un workflow falla.
- Pausa si se agota la cuota de Claude o si el agente deja de responder.

**No hace:**
- No mantiene conversaciones abiertas: cada corrida es una sesión nueva que se apoya en `.factory/`.
- No es un CI: solo corre los tests del proyecto como verificación previa y observa la CI de GitHub.
- No soporta todavía proyectos que no sean Node (la verificación es npm/pnpm).
- No reemplaza tu criterio: los issues dudosos terminan en `factory:needs-human`.

## El bucle, en corto

1. Alguien crea un issue con `factory:ready`.
2. Un tick del orquestador elige proyecto e issue.
3. La fábrica prepara el workspace y lanza el agente con instrucciones.
4. El agente edita, escribe `result.json` y termina.
5. La fábrica corre tests, escanea secretos y publica.
6. Interpreta el resultado: cierra el issue, lo devuelve a la cola o te lo pasa a ti.
7. Si el proyecto lo permite, abre el siguiente issue y el bucle continúa.

Sigue con [Arquitectura](02-arquitectura.md) para ver cómo se implementa, o con [Ciclo de vida](03-ciclo-de-vida.md) para las reglas exactas de transición.
