# 06 · Agentic Factory

Fábrica autónoma de proyectos. Le das una idea o un repositorio; la fábrica convierte el trabajo en *issues* de GitHub, lanza **sesiones efímeras** de Claude Code u OpenCode para resolverlos, verifica los tests y publica. GitHub es la fuente de verdad y Postgres guarda el historial de ejecución.

La memoria entre sesiones vive en archivos del proyecto (`.factory/`), no en el agente: cada corrida nace limpia y muere al terminar.

## Arranque rápido

```bash
cd 06-agentic-factory
pnpm install
cp .env.example .env      # Windows: Copy-Item .env.example .env
pnpm db:up                # Postgres en 127.0.0.1:5433
pnpm build && pnpm start  # dashboard en http://127.0.0.1:3010/
```

Requisitos en la máquina:

- `claude` con sesión iniciada con tu suscripción, u `opencode` configurado.
- `gh auth login` ya hecho.
- Docker para Postgres (o `PERSISTENCE=memory` para probar sin base de datos).

Usa `CLAUDE_MODEL=sonnet`: el modelo por defecto del CLI puede pedir créditos aparte.

## Primer proyecto

```bash
# Desde una idea: repo privado, fase discovery, issue inicial y autopilot
curl -X POST http://127.0.0.1:3010/projects/from-idea \
  -H 'content-type: application/json' \
  -d '{"idea":"Una CLI que convierta recetas en listas de compras"}'

# O adoptar un repo existente
curl -X POST http://127.0.0.1:3010/projects \
  -H 'content-type: application/json' \
  -d '{"name":"mi-repo","repo":"mi-repo","autopilot":true}'
```

También puedes usar el dashboard. Si defines `API_KEY`, todas las llamadas piden `x-api-key` (los SSE aceptan `?key=`).

## El ciclo

```mermaid
flowchart LR
  I[Idea o repo] --> D[discovery]
  D --> P[planning]
  P --> B[building]
  B --> M[maintenance]
  B -.->|necesita persona| H[needs-human]
  H -.->|resume| B
```

1. Descubrimiento entiende el problema y escribe la visión.
2. El planificador escribe la arquitectura y arma el backlog.
3. Los constructores resuelven issue por issue: tests antes de publicar, push a `main`, siguiente issue.
4. Si hace falta una persona, el issue se pausa en `needs-human` y retoma cuando respondes.
5. Al cumplir el checklist *production-ready*, pasa a `maintenance`.

## Documentación

La documentación completa está en [`docs/`](docs/README.md), organizada por necesidad:

| Si quieres… | Empieza por |
| --- | --- |
| Entender qué es y su vocabulario | [Conceptos](docs/explicacion/01-conceptos.md) |
| Ver cómo está construida | [Arquitectura](docs/explicacion/02-arquitectura.md) |
| Entender fases, estados y transiciones | [Ciclo de vida](docs/explicacion/03-ciclo-de-vida.md) |
| Saber qué protege al sistema | [Seguridad](docs/explicacion/04-seguridad.md) |
| Instalarla paso a paso | [Instalación](docs/guias/01-instalacion.md) |
| Dar de alta un proyecto | [Crear un proyecto](docs/guias/02-crear-proyecto.md) |
| Operar, pausar y recuperar | [Operar y recuperar](docs/guias/03-operar-y-recuperar.md) |
| Resolver un fallo | [Troubleshooting](docs/guias/04-troubleshooting.md) |
| Consultar la API | [Documentacion interactiva Scalar](http://127.0.0.1:3010/docs) · [API](docs/referencia/api.md) · [OpenAPI](docs/referencia/openapi.yaml) |
| Consultar variables de entorno | [Configuración](docs/referencia/configuracion.md) |
| Consultar tablas y entidades | [Modelo de datos](docs/referencia/modelo-de-datos.md) |
| Consultar etiquetas y estados | [Etiquetas y estados](docs/referencia/etiquetas-y-estados.md) |
| Buscar un término | [Glosario](docs/referencia/glosario.md) |

El registro histórico de cómo se construyó, fase por fase, está en [`docs/historial/`](docs/historial/).

## Cómo trabaja, en corto

- **Agentes:** `claude -p` sin persistencia de sesión ni configuración del usuario, con git de escritura y `gh` denegados; `opencode run` con `external_directory: deny`. A ambos se les quita `ANTHROPIC_API_KEY` para usar la suscripción.
- **Contrato:** el agente no hace commit, push ni crea issues. Escribe `.factory/outbox/result.json` con `done`, `needs-human` o `blocked`, un resumen, los siguientes issues y `productionReady`.
- **Antes de publicar:** la fábrica corre la suite de tests, escanea el diff por secretos, detecta autores ajenos y recién entonces hace push con su identidad.
- **Frenos:** una corrida por proyecto, `MAX_CONCURRENT_RUNS`, reparto justo entre proyectos, cuota diaria, tope de issues abiertos, pausa por cuota de Claude y pausa tras corridas sin cambios.
- **Fases:** `discovery`, `planning`, `building`, `maintenance`, `stopped`; se guardan en Postgres y en `.factory/project.yml`.

## Estructura

```text
libs/factory/src/          # núcleo hexagonal: dominio, casos de uso y puertos
libs/persistence/          # módulo Postgres reutilizable
src/
  global/                  # configuración y base de datos
  shared/                  # ApiKeyGuard y filtro de errores
  modules/bounded/factory/ # controladores, core y adaptadores
docs/                      # documentación (Diátaxis + C4-lite)
```

El detalle de módulos, puertos y pipeline está en [Arquitectura](docs/explicacion/02-arquitectura.md).

## Pruebas

```bash
pnpm test
pnpm lint
```

Los tests no necesitan Postgres ni agentes: usan dobles en memoria de cada puerto. El bucle completo (tick → corrida → cierre) se ejercita en `factory-loop.spec.ts`.

## Memoria de las sesiones

Cada sesión lee al empezar y actualiza al terminar:

- `.factory/memory.md`: decisiones y convenciones duraderas.
- `.factory/handoff.md`: estado de la última corrida y siguiente paso.
- `.factory/project.yml`: fase del proyecto.
- `docs/`: visión, arquitectura y backlog del producto.
- El issue y su conversación: la tarea concreta.

Regla no negociable ([AGENTS.md](AGENTS.md)): todo se trabaja dentro de `./work-directory`.
