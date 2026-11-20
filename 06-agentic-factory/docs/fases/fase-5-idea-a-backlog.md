# Fase 5 · De la idea al backlog

**Objetivo:** decir "quiero un proyecto que haga X" y que la fábrica pregunte lo que falte,
escriba la visión y la arquitectura, y arme el backlog.

**Criterio de salida:** desde una frase se obtiene un repo con visión, arquitectura y ≥ 5 issues `ready` que el bucle trabaja.

## Flujo

```mermaid
flowchart LR
  I["POST /projects/from-idea<br/>{idea}"] --> R[Repo nuevo<br/>fase discovery<br/>autopilot encendido]
  R --> D["#1 role:discovery<br/>(la idea en el cuerpo)"]
  D -- falta info --> Q[needs-human<br/>hasta 5 preguntas] -- respondes --> D
  D -- done: docs/vision.md --> P["role:planner<br/>fase planning"]
  P -- "docs/architecture.md, docs/backlog.md<br/>hasta 10 issues" --> B[fase building<br/>bucle de constructores]
  B -- backlog vacío --> P2["'Revisar el producto'<br/>role:planner"]
  P2 -- más trabajo --> B
  P2 -- productionReady --> M[fase 7]
```

## Roles

El rol de cada sesión sale de la etiqueta `role:*` del issue (sin etiqueta = constructor) y
cambia sus instrucciones en `buildIssuePrompt`:

| Rol | Hace | No hace | Propone |
| --- | --- | --- | --- |
| Descubrimiento (`role:discovery`) | Pregunta solo lo esencial (máx. 5 preguntas); lo demás lo decide como supuesto. Escribe `docs/vision.md` | Código | Exactamente 1 issue `role:planner` (la fábrica fuerza ese rol) |
| Planificador (`role:planner`) | `docs/architecture.md` y `docs/backlog.md` | Código | Hasta 10 issues de constructor; el primero deja un esqueleto ejecutable con tests. También puede declarar `productionReady` |
| Constructor (sin etiqueta) | Código y tests del issue | Otros issues | Hasta 3 siguientes |
| Revisor | Es código, no un LLM: instala dependencias y corre `npm/pnpm test` antes de publicar. Si falla, no publica y reintenta | — | — |
| Mantenedor | Es código: el triaje toma los issues que abre una persona (sin etiqueta `factory:*`) y los pone en cola. `factory:ignore` los excluye | — | — |

## Transiciones de fase

Las decide el orquestador al cerrar un issue (se guardan en la base y en `.factory/project.yml` en la siguiente corrida):

- Descubrimiento cerrado → `planning`.
- Planificador cerrado en `planning` → `building`.
- Planificador con `productionReady` y checklist en verde → `maintenance` (fase 7).
- Si el planificador no propone trabajo ni declara el producto listo, se pausa el autopilot con un motivo visible en el dashboard.

**Decisión:** no se pide aprobación humana al cerrar el descubrimiento. El objetivo es cero
supervisión, y el agente ya pregunta cuando le falta información. La visión queda en el repo
y la puedes corregir con un comentario o un issue cuando quieras.

## Prueba de salida — ✅ cumplida (2026-11-19)

Una sola llamada:

```bash
POST /projects/from-idea
{"idea":"Quiero un CLI en Node que convierta temperaturas entre Celsius, Fahrenheit y Kelvin. Sin dependencias externas, con tests usando node --test.","name":"Conversor de temperaturas","agent":"claude-code"}
```

| Hora | Qué pasó |
| --- | --- |
| 21:14 | Repo privado `conversor-de-temperaturas`, fase `discovery`, autopilot, issue #1 (`role:discovery`, p0) |
| 21:16 | Descubrimiento escribió `docs/vision.md` (problema, usuarios, MVP con 10 criterios verificables, fuera de alcance y supuestos). La idea era clara: no hizo falta preguntar. Abrió #2 para el planificador → fase `planning` |
| 21:18 | El planificador escribió arquitectura y backlog y abrió **5 issues `ready`** (#3–#7, p0 a p2) → fase `building` |
| 21:18–21:25 | Los constructores resolvieron #3–#7 uno por uno; cada uno con `npm test` en verde antes del push |
| 21:28 | Backlog vacío → planificador (#8) → production-ready (ver [fase 7](fase-7-mantenimiento.md)) |

De la frase a un producto terminado en unos 14 minutos y 8 sesiones efímeras, sin intervención humana.
