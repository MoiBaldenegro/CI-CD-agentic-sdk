# Mapa de bounded contexts

- **Estado:** Borrador · ⏳ se confirma con la idea

## Punto de partida

Una librería pequeña normalmente tiene **un solo bounded context**: `libs/<ctx>/`. Igual que en 06
(un contexto `factory`), se empieza con uno y solo se divide si el glosario muestra que una palabra
significa cosas distintas en dos partes del producto.

## Contextos

| Contexto | Responsabilidad | Carpeta | Lenguaje propio |
| --- | --- | --- | --- |
| ⏳ `<ctx>` | | `libs/<ctx>/src` | términos del glosario |

## Relaciones con sistemas externos

| Externo | Relación DDD | Cómo se protege el dominio |
| --- | --- | --- |
| Código del usuario | Open Host Service: la API pública es el lenguaje publicado | VOs en la frontera, errores del catálogo |
| ⏳ APIs o formatos externos | Anticorruption Layer | El adaptador traduce al modelo propio; el dominio nunca ve el formato externo |

```mermaid
flowchart LR
  user[Código del usuario] -- OHS / API pública --> ctx[⏳ contexto]
  ctx -- ACL vía puertos --> ext[⏳ sistemas externos]
```

## Cuándo dividir en más contextos

Cuando un mismo término necesite dos definiciones en el glosario, o cuando un grupo de casos de uso
no comparta entidades con el resto. La división se propone con ADR.
