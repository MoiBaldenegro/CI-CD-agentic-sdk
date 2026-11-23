# Fase 3 · Pausa humana

**Objetivo:** cuando un agente necesita algo que solo una persona puede dar, la línea se pausa
en ese issue, te dice exactamente qué necesita y retoma sola cuando respondes. No tienes que
tocar etiquetas.

**Criterio de salida:** un issue que necesita un secreto se pausa, el humano lo resuelve y el agente termina.

## Cómo funciona

```mermaid
sequenceDiagram
  participant O as Orquestador
  participant A as Agente (sesión efímera)
  participant G as GitHub
  participant H as Humano
  O->>A: issue #7 (necesita CALC_API_TOKEN)
  A-->>O: result.json status=needs-human, humanRequest="falta CALC_API_TOKEN en .env"
  O->>G: factory:needs-human + comentario con la petición
  H->>O: guarda el secreto (dashboard → .env local)
  H->>G: comenta "listo" (GitHub o dashboard)
  O->>G: detecta respuesta humana → factory:ready
  O->>A: nueva sesión con la conversación del issue en el prompt
  A-->>O: done → tests con el secreto en el entorno → push → cierra
```

- **Distinguir a la fábrica de la persona.** La fábrica comenta con tu misma cuenta de `gh`, así que
  cada comentario suyo lleva la marca invisible `<!-- agentic-factory -->`. Un comentario sin
  marca, posterior al último de la fábrica, cuenta como respuesta humana (`humanAnswered`).
- **La conversación viaja en el prompt.** Cada sesión recibe los últimos 15 comentarios del issue,
  etiquetados como `[fábrica]` o `[humano @usuario]`.
- **Desde el dashboard**, "Responder y reanudar" comenta por ti (sin marca) y devuelve el issue a `ready`.

## Secretos

- Viven en `work-directory/<proyecto>/.env`, que la fábrica agrega al `.gitignore` de cada repo.
  No van en issues ni en el repo.
- Se cargan con `PUT /projects/:slug/secrets/:NOMBRE {value}` o desde el dashboard. La API solo
  devuelve los **nombres**.
- `git clean -fd` no borra archivos ignorados, así que el `.env` sobrevive a cada sincronización.
- La suite de tests corre con esos secretos en el entorno.
- **Escaneo antes de cada push** (`src/modules/bounded/factory/infrastructure/github/secret-scan.ts`):
  - revisa las líneas agregadas del diff buscando tokens de GitHub, Anthropic, OpenAI, AWS,
    Slack, Stripe, Google y claves privadas;
  - además busca **los valores reales del `.env`**;
  - si encuentra algo, no hace push y el issue pasa a `needs-human`. El commit local se
    descarta en la siguiente sincronización.

## Reintentos antes de molestarte

Algunos fallos son recuperables:
- el agente falla;
- los tests salen rojos;
- falta `result.json`.

En esos casos el issue vuelve a `ready` con el detalle del fallo en un comentario. La siguiente
sesión lo ve en la conversación. Tras `MAX_ATTEMPTS` (2) intentos seguidos fallidos, pasa a `needs-human`.

## Prueba de salida — ✅ cumplida (2026-11-19)

Repo `fabrica-fase-2-demo`, issue #7 *Verificar el token de la API de calc*, que exige un token real
que solo puede poner una persona.

1. La sesión implementó el código y respondió `needs-human` pidiendo `CALC_API_TOKEN`. El issue pasó a
   `factory:needs-human` con un comentario que explica exactamente qué falta, y apareció en `/inbox`.
2. Sin respuesta humana, las vueltas siguientes no lo tocaron.
3. Se guardó el secreto con `PUT /projects/fabrica-fase-2-demo/secrets/CALC_API_TOKEN`: queda en el
   `.env` del proyecto, ignorado por git, y la API solo devuelve los nombres.
4. `POST /projects/fabrica-fase-2-demo/issues/7/resume` comentó en el issue y lo devolvió a `ready`.
5. La siguiente vuelta lanzó una sesión nueva (Claude Code, `sonnet`). La suite de la fábrica corrió
   `npm test` con el secreto en el entorno ✅, el escaneo no encontró secretos en el diff, se publicó
   `bc03cf3` en `main` y el issue se cerró con el resumen y el commit.

El valor del token nunca salió de la máquina: no está en el repo, en los comentarios ni en la base.

Esta prueba se hizo ya sobre la arquitectura reestructurada (ver README · Arquitectura). El mismo flujo
lo cubre `factory-loop.spec.ts` (*pausa para el humano y retoma cuando responde*) con dobles en memoria.
