# Agentic Factory — Plan de trabajo

> Copia en el repo del documento [Agentic Factory — Plan de trabajo](https://claude.ai/artifact/JMoKvkXDoVkLs5SpK6kmiN).
> Actualizado: 2026-11-19.

## Visión

Una fábrica que desarrolla productos de punta a punta **sin supervisión**: el humano solo entra
cuando un agente lo pide, resuelve y la fábrica sigue sola.

- **Multi-proyecto:** varios proyectos a la vez, cada uno con sus propias sesiones de agente en paralelo.
- **Arranque por intención:** "quiero iniciar un proyecto, haz esto". La fábrica pregunta solo lo que falta.
- **Documentación primero:** con la idea definida, un subagente escribe visión, arquitectura y backlog antes de tocar código.
- **Ciclo continuo:** cuando un agente termina, abre automáticamente el issue con la siguiente acción. Nunca se queda sin trabajo.
- **Humano como excepción:** lo que necesita una persona (credenciales, pagos, decisiones de producto, aprobar algo riesgoso) se marca, esa rama de trabajo se pausa y continúa al resolverse.
- **Visible en tiempo real:** un dashboard por proyecto muestra qué hace cada agente, qué issue lleva y qué espera al humano.
- **Proyectos nuevos y existentes:** crea desde cero o itera sobre repos que ya existen.

**Tiene fin:** el desarrollo continuo dura hasta que el proyecto es *production-ready*. Ahí pasa a
**mantenimiento** (solo atiende issues que llegan) o se **detiene** y se archiva como está. La decisión es humana.

## Decisión: proyecto nuevo, 05-api se conserva

`05-api/nest-agentic-api` era "una tarea → una corrida de agente". La visión es un **bucle continuo
multi-proyecto guiado por issues**, así que se construye como proyecto nuevo en `06-agentic-factory/`,
copiando de 05 las piezas que ya funcionan. `05-api` queda como está.

| Pieza de 05-api | Decisión | Por qué |
| --- | --- | --- |
| NestJS | Conservar | Mismo stack, ya conocido |
| BullMQ + Redis | Conservar (fase 6) | Colas por proyecto y límite de concurrencia |
| Login usuario/contraseña con sesión firmada | Conservar (fase 4) | Ya probado; protege el dashboard |
| Sandbox `work-directory` | Conservar | Regla no negociable de AGENTS.md |
| `gh` + clon/push + identidad forzada + detección de autores ajenos | Conservar (fase 2) | Crear repo, iterar y firmar commits |
| Admisión con preguntas (intake) | Rehacer (fase 5) | Pasa a ser el agente Descubrimiento |
| Modelo `Task` y su máquina de estados | Reconstruir | El trabajo vive en GitHub Issues |
| Adaptador OpenCode CLI | Reescribir + sumar Claude Code CLI | Eventos JSON en vivo; ambos con la suscripción |
| Interfaz manual | Reemplazar (fase 4) | Dashboard multi-proyecto en tiempo real |
| Persistencia en memoria | Reemplazar | Postgres obligatorio para 24/7 |

## Arquitectura objetivo

El orquestador es código determinista: lee GitHub, decide qué rol despertar en qué proyecto y lanza
una sesión de agente en su carpeta. Los agentes nunca hablan entre sí; se pasan el trabajo por issues.

```mermaid
flowchart LR
  H[Humano<br/>aprueba fases y resuelve pausas] --> D[Dashboard<br/>un panel por proyecto, en vivo]
  H -. o responde directo en GitHub .-> GH
  subgraph API[API Agentic Factory · NestJS]
    O[Orquestador<br/>lee issues factory:ready<br/>elige rol y proyecto<br/>aplica límites] --> Q[Cola y Postgres<br/>projects, runs, run_events]
  end
  API -- eventos en vivo SSE --> D
  O <--> GH[(GitHub · fuente de verdad<br/>repos y main<br/>issues con factory:*<br/>.factory/ y docs/)]
  Q -- despierta sesiones --> S
  subgraph S[Sesiones efímeras · Claude Code / OpenCode por suscripción]
    A[Proyecto A<br/>constructor]
    B[Proyecto B<br/>planificador]
    C[Proyecto C<br/>esperando humano]
  end
  S -- commit + push a main<br/>abren el siguiente issue --> GH
```

### Sesiones efímeras, memoria en archivos

Cada tarea abre una sesión nueva del CLI (Claude Code u OpenCode, **con la suscripción**, sin API key)
que muere al terminar. Nada se recuerda entre sesiones salvo lo escrito en el repo:

- `docs/vision.md` y `docs/architecture.md`: qué es el producto y cómo está hecho.
- `.factory/memory.md`: decisiones, convenciones y aprendizajes. Cada sesión lo lee al empezar y lo actualiza al terminar.
- `.factory/handoff.md`: estado exacto en que quedó la última corrida y qué sigue.
- El issue: la tarea concreta, con sus criterios de aceptación.

## Ciclo de vida de un proyecto

Una frase del humano arranca el proyecto; desde el backlog, el bucle se alimenta solo porque cada
corrida termina abriendo el issue siguiente.

```mermaid
flowchart TD
  I[Idea del humano] --> DS[Descubrimiento<br/>pregunta lo que falta] --> PL[Planificador<br/>docs/ y backlog en issues]
  PL --> BL[Backlog<br/>issues factory:ready]
  BL --> OR[Orquestador<br/>toma el más prioritario] --> CO[Constructor<br/>código y tests en main]
  CO --> RV[Revisor<br/>tests y lint]
  RV --> NH{¿Necesita humano?}
  NH -- no --> CI[Cierra el issue<br/>y abre el siguiente] --> BL
  NH -- sí --> PA[Pausa needs-human] --> HR[Humano resuelve<br/>y lo regresa a ready] --> BL
  RV -- production-ready --> MT[Mantenimiento o detenido<br/>solo issues nuevos]
```

## Estados y etiquetas

GitHub es la fuente de verdad: el estado de cada pieza de trabajo es una etiqueta del issue, y el del
proyecto vive en `.factory/project.yml` del repo. Si la API se reinicia, reconstruye todo leyendo GitHub.

**Fase del proyecto** (`.factory/project.yml`):

| Fase | Qué pasa | Sale cuando |
| --- | --- | --- |
| `discovery` | El agente pregunta lo que falta | La idea queda definida y el humano la aprueba |
| `planning` | Se escriben docs y backlog inicial | Existe `docs/` y al menos un issue `factory:ready` |
| `building` | Bucle: issue → código → siguiente issue | Se cumple el checklist *production-ready* y el humano lo confirma |
| `maintenance` | Solo se atienden issues que llegan | El humano lo detiene o lo reactiva |
| `stopped` | Nada corre; el repo queda como está | El humano lo reactiva |

**Estado de cada issue** (etiquetas, una a la vez):

| Etiqueta | Significado | Quién la pone |
| --- | --- | --- |
| `factory:ready` | Listo para que lo tome un agente | Planificador o humano |
| `factory:in-progress` | Un agente lo está trabajando (id de corrida en un comentario) | Orquestador |
| `factory:needs-human` | Pausado: requiere una persona; el comentario dice exactamente qué | Agente |
| `factory:review` | Terminado con algo que revisar (tests fallando, autor ajeno, cambio riesgoso) | Orquestador |
| `factory:blocked` | Depende de otro issue aún abierto | Planificador |
| *(cerrado)* | Hecho; el commit en `main` lo referencia | Orquestador |

Auxiliares: `type:feature|bug|docs|chore` y `priority:p0…p3`. Un `needs-human` se resuelve cuando el
humano comenta y regresa la etiqueta a `factory:ready` (desde GitHub o el dashboard).

## Roles de agentes

Cinco roles, cada uno una sesión efímera con su propio prompt y permisos. El orquestador (código, no LLM)
decide a quién despertar y cuándo.

| Rol | Se activa cuando | Produce | Permisos |
| --- | --- | --- | --- |
| Descubrimiento | Proyecto nuevo o feature grande | Preguntas al humano, luego `docs/vision.md` | Solo conversación |
| Planificador | Visión aprobada, o el backlog `ready` baja de N | `docs/architecture.md`, `docs/backlog.md` e issues con criterios | Leer repo, escribir `docs/`, crear issues |
| Constructor | Hay un issue `factory:ready` | Código y tests en `main`, cierre del issue y **el siguiente issue** | Repo completo en `work-directory`, git sobre ese repo |
| Revisor | Un constructor termina | Tests y lint; si falla, reabre o marca `factory:review` | Leer repo, correr tests |
| Mantenedor | Fase `maintenance` y llega un issue | Triaje y paso al constructor | Leer repo, etiquetar issues |

Cualquier rol puede pedir al humano: comenta qué necesita, pone `factory:needs-human` y termina.

## Plan por fases

Cada fase deja algo usable; no se pasa a la siguiente sin cumplir su criterio de salida.

1. **Fundaciones — ✅ hecha (2026-11-19).** Proyecto en `06-agentic-factory/`, Postgres propio,
   adaptadores de Claude Code CLI y OpenCode CLI (suscripción) con eventos JSON en vivo, memoria en archivos.
   - Sale cuando: una sesión corre en `work-directory/<proyecto>` y sus eventos quedan en `run_events`. Detalle: [fase-1-fundaciones.md](fases/fase-1-fundaciones.md).
2. **GitHub como estado — ✅ hecha (2026-11-19).** Repo por proyecto, etiquetas `factory:*`, polling de issues,
   orquestador que toma `factory:ready`; el constructor cierra el issue y abre el de la siguiente acción.
   - Sale cuando: con 3 issues creados a mano, la fábrica los resuelve y genera el siguiente sin intervención. Detalle: [fase-2-github.md](fases/fase-2-github.md).
3. **Pausa humana — ✅ hecha (2026-11-19).** `factory:needs-human`: el agente explica qué necesita, el orquestador no lo retoma hasta que el humano responde.
   - Sale cuando: un issue que necesita un secreto se pausa, el humano lo resuelve y el agente termina. Detalle: [fase-3-pausa-humana.md](fases/fase-3-pausa-humana.md).
4. **Dashboard en tiempo real — ✅ hecha (2026-11-19).** Vista por proyecto: fase, corridas activas, log en vivo (SSE), backlog por estado y bandeja "te necesitan".
   - Sale cuando: se ve en vivo lo que hace el agente y se puede devolver un issue a `ready` desde la bandeja. Detalle: [fase-4-dashboard.md](fases/fase-4-dashboard.md).
5. **De la idea al backlog — ✅ hecha (2026-11-19).** Descubrimiento + Planificador: "quiero un proyecto que haga X" → preguntas → repo con `docs/` e issues.
   - Sale cuando: desde una frase se obtiene un repo con visión, arquitectura y ≥ 5 issues `ready` que el bucle trabaja. Detalle: [fase-5-idea-a-backlog.md](fases/fase-5-idea-a-backlog.md).
6. **Multi-proyecto — ✅ hecha (2026-11-20).** Sesiones en paralelo, límites de concurrencia global y por proyecto, freno por uso de la ventana de la suscripción.
   - Sale cuando: 3 proyectos avanzan 24 h seguidas sin choques. Detalle: [fase-6-multi-proyecto.md](fases/fase-6-multi-proyecto.md).
7. **Fin del desarrollo continuo — ✅ hecha (2026-11-19).** Checklist *production-ready*, paso a `maintenance` y botón de detener o reactivar.
   - Sale cuando: un proyecto en mantenimiento solo corre agentes al llegar un issue nuevo. Detalle: [fase-7-mantenimiento.md](fases/fase-7-mantenimiento.md).
8. **Operación sin supervisión — 🔜 siguiente sprint.** No perder trabajo de corridas cortadas, acciones "solo humano" impuestas por la fábrica, agente de respaldo cuando Claude está al límite, servidor que se recupera solo y pruebas del dashboard.
   - Sale cuando: un proyecto nuevo llega a `maintenance` con 0 intervenciones técnicas. Detalle: [fase-8-operacion-sin-supervision.md](fases/fase-8-operacion-sin-supervision.md).

## Riesgos y guardarraíles

Con cero supervisión, el mayor riesgo es que un agente siga trabajando mal sin que nadie lo vea. Cada
riesgo tiene un freno automático que lo convierte en `needs-human`.

| Riesgo | Guardarraíl |
| --- | --- |
| Bucle infinito de issues triviales o repetidos | Tope de issues abiertos; rechazo de duplicados; 3 corridas seguidas sin cambios pausan el proyecto |
| Agotar la suscripción | Leer `rate_limit` de cada corrida y pausar al pasar un umbral de la ventana de 5 h |
| `main` roto tras un push directo | Tests tras cada corrida; si fallan, el siguiente issue es arreglarlo (`p0`); 2 fallos seguidos pausan |
| Agente fuera de su carpeta o en otros repos | Un clon por proyecto en `work-directory`, herramientas limitadas, `external_directory: deny`; a futuro, contenedor por sesión |
| Dos sesiones editando el mismo repo | Una corrida activa por proyecto (ya aplicado: 409) |
| Decisiones de producto tomadas por el agente | Alcance, pagos, dominios, datos personales y borrado de datos son siempre `needs-human` |
| Secretos en el repo | Escaneo antes de cada push; los secretos los pone el humano, nunca en issues |
| Identidad de commits falsa | Identidad forzada por entorno + detección de autores ajenos |

## Decisiones

- [x] **Motor de agente:** CLIs por suscripción (`claude -p` y `opencode run`), sesiones efímeras, memoria en archivos. No se usa el SDK ni API key.
- [x] **OpenCode:** se queda como segundo adaptador.
- [x] **Dónde:** proyecto nuevo `06-agentic-factory/`; `05-api` sin cambios.
- [x] **Lectura de GitHub:** polling al inicio (funciona en local sin exponer nada).
- [x] **¿Qué es *production-ready*?** Tests verdes, README con instrucciones, visión documentada y sin bugs ni `p0` abiertos. El agente lo propone y la fábrica lo comprueba. El despliegue queda fuera por ahora.
- [ ] **¿Aprobación humana entre fases?** Propuesta: sí al cerrar `discovery` y al pasar a `maintenance`.
- [x] **Push directo a `main`** tras tests verdes y escaneo de secretos. Los PR con auto-merge quedan como opción futura.
- [ ] **Aislamiento:** contenedor por sesión, ¿cuándo?
- [x] **Umbral de uso** de la ventana de la suscripción para pausar: 90 % (`RATE_LIMIT_PAUSE_AT`). Probado en vivo: pausó los proyectos con Claude Code y OpenCode siguió.
