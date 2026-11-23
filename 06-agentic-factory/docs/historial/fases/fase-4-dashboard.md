# Fase 4 · Dashboard en tiempo real

**Objetivo:** ver en vivo qué hace cada línea y resolver lo que te necesita sin entrar a GitHub.

**Criterio de salida:** se ve en vivo lo que hace el agente y se puede devolver un issue a `ready` desde la bandeja.

Abre `http://127.0.0.1:3010/`. Es un solo archivo, `public/index.html`, en HTML, CSS y JS sin
dependencias, servido por Nest.

## Diseño

La metáfora es una planta de producción: cada proyecto es una **línea**, cada issue una **orden de trabajo**.

- **Paleta:** concreto y gis para la estructura. El amarillo de seguridad se usa solo para "te
  necesito" (el cordón *andon*) y el verde de señal solo para "está corriendo".
- **Estilo:** profundidad con bordes, sin sombras. Tipografía IBM Plex Sans Condensed para la
  rotulación y IBM Plex Mono para ids y la consola.

| Zona | Qué muestra |
| --- | --- |
| **Tablero andon** (arriba) | Una lámpara por línea: corriendo, te necesita, revisión, pausada sola, en espera o detenida. También muestra las corridas activas, si la ventana de Claude está en pausa y el cordón "Te necesitan (N)" |
| **Estaciones** | Fase de la línea: descubrimiento → planeación → construcción → mantenimiento, o detenida |
| **Controles** | Autopilot, agente de la línea, detener o reactivar, pasar a mantenimiento o volver a construcción |
| **Órdenes de trabajo** | Issues abiertos por estado: en cola, en curso, te necesita, revisión, bloqueado. Botón "+ Orden de trabajo" |
| **Consola** | Corridas de la línea y el log en vivo de la seleccionada (`/runs/:id/stream`): texto, herramientas, tests, push y límites de uso |
| **Secretos** | Nombres de las variables del `.env` de la línea y formulario para agregar o reemplazar |
| **Bandeja** (derecha) | Issues `needs-human`, `review` y `blocked` de todas las líneas, con lo que pidió el agente, una caja de respuesta y el botón "Responder y reanudar" |
| **Turno** | Feed en vivo de los eventos de la fábrica |
| **Nueva línea** | Crear un proyecto desde una idea (fase 5) |

## API nueva

| Método | Ruta | Uso |
| --- | --- | --- |
| GET | `/state` | Proyectos, corridas activas, pausa, configuración y últimos eventos |
| GET | `/inbox` | Lo que necesita a una persona, de todas las líneas |
| GET | `/events` | SSE con los eventos de la fábrica: `run.started`, `run.finished`, `issue.updated`, `project.*`, `orchestrator.pause/resume` |
| GET | `/projects/:slug/issues` | Issues abiertos con su estado (caché de 15 s; `?fresh=1` la salta) |
| POST | `/projects/:slug/issues` | Crea un issue `factory:ready` |
| GET | `/projects/:slug/issues/:n/comments` | Conversación del issue |
| POST | `/projects/:slug/issues/:n/resume` `{comment?}` | Comenta como humano y devuelve el issue a la cola |
| GET / PUT | `/projects/:slug/secrets[/:NOMBRE]` | Nombres de los secretos / guardar o borrar uno (`value: null`) |

**API_KEY:** si está definida, el dashboard la pide una vez y la guarda en `localStorage`.
`EventSource` no puede mandar headers, así que el guard también acepta `?key=`.

## Prueba de salida — ✅ cumplida (2026-11-19)

- `GET /` sirve el dashboard (`text/html`, público). Los datos pasan por la API con su guard.
- `GET /events` (SSE) emitió en vivo `issue.updated`, `run.started`, `project.created`, `run.finished`
  y los cambios de fase mientras dos proyectos corrían a la vez.
- `/state` lista proyectos, corridas activas, pausa y configuración; `/inbox` mostró el issue #7 de la
  demo mientras esperaba `CALC_API_TOKEN`. Se respondió desde la API de la bandeja (`resume`) y el
  issue volvió a la cola (ver [fase 3](fase-3-pausa-humana.md)).
- `/runs/:id/stream` reproduce lo guardado y sigue en vivo sin duplicados (primero se suscribe a lo
  vivo con buffer y después lee la base).
- Todas las rutas que usa el HTML existen en los controladores nuevos (`factory`, `projects`, `runs`).
