# Modelo de datos

- **Estado:** Borrador · ⏳ llega con la idea

En una librería sin base de datos propia, el "modelo de datos" son las **entidades y value objects
del dominio** y, si el producto guarda algo (archivos, caché, almacenamiento del navegador), el
**formato persistido**. Ambos se documentan aquí.

## Modelo del dominio (diagrama ER / de clases)

```mermaid
classDiagram
  class Entidad {
    ⏳
  }
```

## Diccionario de datos

| Entidad / VO | Campo | Tipo | Obligatorio | Validación (regla) | Descripción |
| --- | --- | --- | --- | --- | --- |
| ⏳ | | | | RN-… | |

## Formato persistido (solo si el producto guarda datos)

- Cada formato persistido lleva un campo `version` desde el primer día.
- **Migraciones:** la librería lee la versión actual y la anterior y migra al leer
  (`migrate(vN) → vN+1`), con una prueba por migración con datos reales de la versión vieja.
- Dejar de leer una versión de formato es un cambio mayor (SemVer).

## Índices

⏳ Solo si el producto mantiene estructuras de búsqueda en memoria o en disco: qué consulta acelera
cada una y cuál es su costo.
