# Documentación de la fábrica agéntica

Esta carpeta explica qué es la fábrica, cómo está construida y cómo se opera. Está organizada con el método [Diátaxis](https://diataxis.fr/): cada documento responde a una necesidad distinta y evita mezclar teoría, pasos y referencia.

Si es tu primera vez, empieza por **[Conceptos](explicacion/01-conceptos.md)** y luego sigue la **[Guía de instalación](guias/01-instalacion.md)**.

## Mapa de la documentación

| Necesito… | Documento | Tipo |
| --- | --- | --- |
| Entender qué es la fábrica y su vocabulario | [Conceptos](explicacion/01-conceptos.md) | Explicación |
| Ver cómo está construida por dentro | [Arquitectura](explicacion/02-arquitectura.md) | Explicación |
| Entender fases, estados y transiciones | [Ciclo de vida](explicacion/03-ciclo-de-vida.md) | Explicación |
| Saber qué protege al sistema y cómo | [Seguridad](explicacion/04-seguridad.md) | Explicación |
| Instalarla desde cero | [Instalación](guias/01-instalacion.md) | Guía |
| Dar de alta un proyecto | [Crear un proyecto](guias/02-crear-proyecto.md) | Guía |
| Operar, pausar, recuperar y cerrar issues | [Operar y recuperar](guias/03-operar-y-recuperar.md) | Guía |
| Resolver un fallo concreto | [Troubleshooting](guias/04-troubleshooting.md) | Guía |
| Consultar endpoints HTTP y SSE | [API](referencia/api.md) | Referencia |
| Abrir la referencia interactiva | [Scalar](http://127.0.0.1:3010/docs) | Interfaz |
| Consultar variables de entorno | [Configuración](referencia/configuracion.md) | Referencia |
| Consultar tablas y entidades | [Modelo de datos](referencia/modelo-de-datos.md) | Referencia |
| Consultar etiquetas y estados | [Etiquetas y estados](referencia/etiquetas-y-estados.md) | Referencia |
| Buscar un término | [Glosario](referencia/glosario.md) | Referencia |

## Documentación histórica

Los documentos de [historial/](historial/) son el registro cronológico de cómo se construyó la fábrica, fase por fase. Se conservan sin editar como memoria del proyecto: pueden mencionar estados intermedios que ya no coinciden con el código actual. Para entender el sistema de hoy, usa las secciones de arriba.

- [Plan original](historial/PLAN.md)
- [Fases 1–8](historial/fases/)

## Convenciones de estos documentos

- Los diagramas usan [Mermaid](https://mermaid.js.org/); GitHub y la mayoría de visores Markdown los renderizan.
- Los nombres de archivos y variables aparecen en `monospace` y con su ruta real cuando aporta.
- «La fábrica» es el servicio descrito en este directorio (`06-agentic-factory`).
- «Agente» es una sesión efímera de Claude Code u OpenCode lanzada por la fábrica, no un proceso persistente.
