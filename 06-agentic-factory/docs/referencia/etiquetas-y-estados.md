# Etiquetas y estados

La fábrica no guarda el estado de los issues en una base de datos: lo guarda en **etiquetas de GitHub**. Este documento es la referencia de cada etiqueta, su significado y las transiciones que la fábrica aplica.

## Etiquetas de estado (`factory:*`)

Un issue lleva **una sola** etiqueta de estado a la vez. `factory:ignore` es la excepción: excluye el issue de todo trabajo.

| Etiqueta | Color | Significado |
| --- | --- | --- |
| `factory:ready` | `#0e8a16` | Listo para que lo tome un agente. |
| `factory:in-progress` | `#1d76db` | Un agente lo está trabajando. |
| `factory:needs-human` | `#fbca04` | Pausado: necesita una persona. |
| `factory:review` | `#d93f0b` | Terminado con algo que revisar. |
| `factory:blocked` | `#b60205` | Depende de otro issue abierto o de una decisión. |
| `factory:ignore` | `#ededed` | La fábrica no toca este issue. |

La fábrica crea estas etiquetas en cada repositorio si no existen (`ensureLabels`). El estado se deriva de las etiquetas con `IssueStatus.fromLabels`; si no hay ninguna `factory:*`, el estado es `null` (sin triage).

### Quién pone cada estado

| Estado | Lo pone |
| --- | --- |
| `ready` | La persona al crear el issue, el triage automático o la fábrica al recuperar/reintentar. |
| `in-progress` | El orquestador al lanzar la corrida. |
| `needs-human` | La fábrica al escalar (fallos, secretos, petición del agente). |
| `review` | La fábrica cuando detecta autores ajenos en el commit. |
| `blocked` | La fábrica cuando el agente se declara bloqueado. |
| `ignore` | Una persona. |

## Etiquetas de rol (`role:*`)

| Etiqueta | Rol | Seguimientos máximos | Notas |
| --- | --- | --- | --- |
| *(ninguna)* | `constructor` | 3 | Implementa. Es el rol por defecto. |
| `role:discovery` | `discovery` | 1 | Define el producto; al terminar en `discovery`, pasa a `planning`. |
| `role:planner` | `planner` | 10 | Planifica, revisa el producto y decide si es producción. |

`IssueRole.fromLabels` prioriza `discovery` sobre `planner`; si no hay ninguna, es `constructor`. El constructor no lleva etiqueta.

## Etiquetas de tipo (`type:*`)

| Etiqueta | Significado |
| --- | --- |
| `type:feature` | Funcionalidad. Es el tipo por defecto al crear por API. |
| `type:bug` | Error. |
| `type:docs` | Documentación. |
| `type:chore` | Mantenimiento. |

## Etiquetas de prioridad (`priority:*`)

| Etiqueta | Orden | Significado |
| --- | --- | --- |
| `priority:p0` | 0 | Urgente. La usa la vigilancia de CI. |
| `priority:p1` | 1 | Alta. |
| `priority:p2` | 2 | Media. Es la prioridad por defecto si no hay etiqueta. |
| `priority:p3` | 3 | Baja. |

La selección ordena por `rank` (p0 primero) y, a igualdad, por número de issue (el más antiguo).

## Marcadores internos

| Marcador | Dónde | Para qué |
| --- | --- | --- |
| `<!-- agentic-factory -->` | Comentarios | Distingue un comentario de la fábrica de uno humano. `fromFactory` se calcula con esto. |
| `<!-- factory-ci:<workflow> -->` | Cuerpo de issues de CI | Evita abrir más de un issue por workflow mientras siga abierto. |

No borres estos marcadores: la fábrica los usa para decidir si un humano respondió y para no duplicar issues.

## Transiciones de estado

```mermaid
stateDiagram-v2
  [*] --> ready: creación o triage
  ready --> in_progress: el orquestador lanza
  in_progress --> ready: recuperación, reintento, agente no disponible
  in_progress --> needs_human: escalada o secretos
  in_progress --> review: autores ajenos
  in_progress --> blocked: el agente se bloquea
  in_progress --> closed: done
  needs_human --> ready: resume
  review --> ready: resume
  blocked --> ready: resume
  needs_human --> closed: close
  review --> closed: close
  blocked --> closed: close
  ready --> ignore: persona
  ignore --> [*]
  closed --> [*]
```

### Reglas finas

- **Triage automático:** si `AUTO_TRIAGE=true`, los issues abiertos sin ninguna etiqueta `factory:*` pasan a `ready` en el siguiente tick.
- **Respuesta humana automática:** un issue en `needs-human` vuelve a `ready` solo si hay un comentario humano **después** del último comentario de la fábrica. Para `review` y `blocked`, usa el endpoint `resume` explícitamente.
- **Recuperación:** al arrancar o en el primer tick, un issue `in-progress` sin corrida viva vuelve a `ready`.
- **Reintentos:** `failed`, `no-result` y `tests-failed` vuelven a `ready` hasta `MAX_ATTEMPTS`; luego pasan a `needs-human`.
- **`agent-unavailable`:** vuelve a `ready` sin contar intento.
- **Cierre:** solo `done` cierra el issue automáticamente; el resto espera a una persona.

## El contrato `result.json`

Al terminar, el agente escribe `.factory/outbox/result.json`. La fábrica lo lee, lo borra y actúa.

```json
{
  "status": "done",
  "summary": "Se añadió paginación con cursor y tests.",
  "humanRequest": null,
  "productionReady": false,
  "nextIssues": [
    {
      "title": "Añadir filtros a /users",
      "body": "Filtrar por rol y estado.",
      "type": "feature",
      "priority": "p2",
      "role": "constructor"
    }
  ]
}
```

| Campo | Obligatorio | Valores |
| --- | --- | --- |
| `status` | Sí | `done`, `needs-human`, `blocked`. |
| `summary` | Sí | Texto para el comentario del issue. |
| `humanRequest` | Si `status` es `needs-human` | Qué necesita la persona. |
| `productionReady` | No | `true` si el producto cumple el checklist. |
| `nextIssues` | No | Issues propuestos; se recortan al máximo del rol y a `MAX_OPEN_ISSUES`. |

Si el archivo falta, el outcome es `no-result`. Si el JSON es inválido, también se trata como ausente.

### Cómo se interpreta `nextIssues`

| Rol del issue que termina | Máximo propuesto |
| --- | --- |
| `constructor` | 3 |
| `discovery` | 1 |
| `planner` | 10 |

Se descartan títulos ya abiertos (comparación normalizada: minúsculas, sin acentos, solo alfanuméricos) y se respeta el techo de `MAX_OPEN_ISSUES`.

## Checklist de producción

El planner marca `productionReady: true`; la fábrica verifica:

1. La suite de tests corrió y pasó.
2. El `README.md` tiene al menos 200 caracteres.
3. Existe `docs/vision.md`.
4. No hay issues abiertos `priority:p0` ni `type:bug`.

Si todo se cumple, el proyecto pasa a `maintenance`. Si no, se abre un `p0` de corrección y el proyecto pasa a `building`.

## Issues que crea la fábrica

| Origen | Título | Etiquetas |
| --- | --- | --- |
| Proyecto desde idea | «Definir el producto (descubrimiento)» | `factory:ready`, `type:docs`, `priority:p0`, `role:discovery` |
| Backlog vacío en `building` | «Revisar el producto y planear lo siguiente» | `factory:ready`, `type:chore`, `priority:p1`, `role:planner` |
| CI roja | Un issue por workflow | `factory:ready`, `type:bug`, `priority:p0` + marcador `<!-- factory-ci:… -->` |
| Seguimiento | Título propuesto por el agente | `factory:ready`, `type:*`, `priority:*`, `role:*` |

## Resumen operativo

- Para que la fábrica trabaje un issue: `factory:ready` (o ninguna etiqueta con `AUTO_TRIAGE=true`).
- Para que lo ignore: `factory:ignore`.
- Para que lo implemente: sin `role:*`.
- Para que lo planifique: `role:planner`.
- Para descubrimiento: `role:discovery`.
- Para responder: comenta y usa `resume` (o comenta directamente en `needs-human`).
- Para descartar: `close`.
