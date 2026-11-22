# Fase 8 · Operación sin supervisión (backlog del siguiente sprint)

**Objetivo:** que un proyecto real vaya de la idea a producción sin que una persona tenga que
rescatar trabajo, frenar acciones peligrosas o reiniciar la fábrica. La persona solo hace lo que
de verdad es suyo: decisiones de producto y acciones con su cuenta.

**Criterio de salida:** un proyecto nuevo llega a `maintenance` con **0 intervenciones técnicas**
en la fábrica. Solo cuentan como válidas las acciones de la lista "solo humano" (F8-02).

## De dónde sale este backlog

La prueba con **article-voice** (2026-11-20 a 22): la fábrica cerró ~45 issues y llevó el paquete
a npm, pero hubo que intervenir a mano en estos casos:

| Qué pasó | Issue | Tarea |
| --- | --- | --- |
| Una corrida cortada por el tiempo máximo iba a perder su código al reintentar; se rescató a mano con un parche | #25 | F8-01 |
| El workflow de release publicaba en npm con cualquier push a `main` | #24, #29 | F8-02 |
| La fábrica quedó parada días por la ventana de Claude (92 %), con OpenCode disponible | — | F8-03 |
| Mediciones largas (benchmarks) chocaban con el tiempo máximo de 30 min | #25 | F8-04 |
| El servidor se caía junto con la sesión que lo lanzó; hubo que relanzarlo a mano | — | F8-05 |
| El dashboard tenía errores (consola vacía, mensaje rojo cada 30 s) que nadie detectó hasta usarlo | — | F8-06 |
| El planificador cerró un issue de investigación sin hacerlo | #17 | F8-07 |
| El planificador dijo "no pude correr pnpm verify" y aun así declaró el producto listo | #47 | F8-07 |
| Los PR de Dependabot quedaron fuera del flujo; hubo que pasarlos a issue a mano | #38–#44 | F8-08 |
| `main` no se puede proteger porque la fábrica sube directo a ella | — | F8-09 |

## Backlog

Prioridad: **P0** = bloquea el criterio de salida · **P1** = intervención frecuente · **P2** = mejora.
Tamaño: S (≤ ½ día) · M (1–2 días) · L (3+ días).

### F8-00 · Dejar al día la rama actual — P0 · S

Los commits locales y los cambios sin commit de la prueba van a la rama y a un PR antes de empezar.
Esos cambios son el cierre de la fase 6, la vigilancia del CI, la regla del planificador, el botón
Cerrar, la carga del dashboard, el aviso del tope diario, la caché de issues y la regla de no usar `gh`.

- [ ] Commits por tema, `pnpm test` y `tsc` en verde, PR abierto.

### F8-01 · Nunca perder trabajo de una corrida cortada — P0 · M

Hoy, si una corrida termina en `failed`, `interrupted` o por tiempo, el siguiente intento hace
`checkout -f` y `clean -fd` y el código a medias desaparece.

- [ ] Al cortarse una corrida con cambios, la fábrica los sube a la rama `factory/wip/<issue>`
      (commit con la identidad de la fábrica, sin pasar por los tests).
- [ ] El siguiente intento del mismo issue arranca desde esa rama y el prompt lo dice ("hay
      trabajo previo: …"); al publicar, la rama se borra.
- [ ] Las salidas ignoradas por git que el agente marque como resultados (`out/`, mediciones) se
      conservan entre intentos.
- [ ] Prueba: corrida que excede el tiempo → reintento que ve los cambios previos.

### F8-02 · Acciones que siempre requieren a una persona, impuestas por la fábrica — P0 · M

Hoy estas reglas solo viven en el prompt. La fábrica debe hacerlas cumplir.

- [ ] Lista "solo humano" en código: publicar paquetes, desplegar, crear o rotar credenciales,
      gastar dinero, proteger o borrar ramas, cambiar la visibilidad del repo.
- [ ] Ampliar `SHELL_DENY` con `npm publish`, `pnpm publish`, `docker push`, `vercel`, `fly deploy`,
      `gh release` y similares.
- [ ] Revisión del diff antes de publicar: si un workflow nuevo o cambiado publica o despliega sin
      depender de una variable o un environment que active la persona, no se publica y el issue
      pasa a `needs-human` con la explicación.
- [ ] Bandeja "acciones humanas" en el dashboard. Junta lo que los planificadores dejan como
      pendiente humano (p. ej. "configurar Trusted Publishing", "proteger main"), con pasos y un
      botón "hecho".

### F8-03 · Seguir trabajando cuando Claude está al límite — P0 · M

- [ ] Agente de respaldo por proyecto (`fallbackAgent: opencode`). Con la ventana de Claude en
      pausa, el orquestador lanza con el respaldo en vez de esperar.
- [ ] La pausa semanal (`seven_day`) cuenta igual que la de 5 h, con su propio umbral.
- [ ] El dashboard muestra con qué agente corrió cada issue y por qué (respaldo, pausa).
- [ ] Prueba: con la pausa activa, un proyecto con respaldo sigue y uno sin respaldo espera.

### F8-04 · Corridas largas sin cortes — P1 · S

- [ ] Etiqueta `run:long` (o tipo "medición") con tiempo máximo propio, p. ej. 90 min.
- [ ] Regla en el prompt: escribir resultados parciales en disco y en el informe a medida que salen.
      No dejar el informe para el final ni hacer esperas largas con `sleep`.
- [ ] Antes de cortar por tiempo, aviso al agente ("quedan 5 min: deja tu resultado").

### F8-05 · Servidor que se recupera solo — P1 · S

- [ ] Arranque como servicio de Windows (o pm2) con reinicio automático y log rotado.
- [ ] `GET /health` con estado del orquestador, la base y `gh`.
- [ ] Documentar el arranque y la parada en el README de la fábrica.

### F8-06 · Pruebas del dashboard — P1 · M

- [ ] Prueba de Playwright que carga el dashboard con datos falsos y falla si hay un error de JS, si
      aparece un mensaje rojo en 60 s o si la consola o las órdenes no cargan.
- [ ] Cubrir la bandeja ("Responder y reanudar", "Cerrar") y el aviso del tope diario.
- [ ] Corre en `pnpm test` (o en un `pnpm test:e2e` del CI de la fábrica).

### F8-07 · Verificar lo que dicen los agentes — P1 · M

- [ ] Si un issue del planificador pide construir, medir o investigar y el planificador lo cierra sin
      proponer seguimiento, la fábrica lo reabre como constructor. Se hace cumplir en
      `ConcludeIssueRun`, no solo en el prompt.
- [ ] Si la corrida tuvo herramientas denegadas, el comentario del issue lo dice y `productionReady`
      no se acepta hasta que los tests corran en esa misma sesión.
- [ ] El resumen del agente se contrasta con los eventos: si dice "tests en verde" sin haber corrido
      tests, se marca.

### F8-08 · PR de bots dentro del flujo — P1 · S

- [ ] El triaje convierte cada PR de Dependabot o Renovate en un issue `type:chore` (o los agrupa en
      uno). La fábrica aplica la actualización en su rama, corre `verify` y cierra el PR con el motivo.
- [ ] Versiones mayores que rompen se dejan fuera con el error exacto, sin bloquear el resto.

### F8-09 · Trabajar con PR y `main` protegida — P2 · L

- [ ] Opción por proyecto `publish: pr`: la fábrica sube a `factory/<issue>`, abre el PR y lo
      fusiona sola cuando el CI de GitHub pasa (auto-merge).
- [ ] Con CI en rojo, el PR se queda abierto y el issue vuelve a la cola con el log.
- [ ] Permite activar la protección de `main` sin frenar a la fábrica.

### F8-10 · Métricas de la fábrica — P2 · M

- [ ] Por proyecto: corridas por día, tiempo por issue, reintentos, tasa de `needs-human`, uso de la
      ventana por agente.
- [ ] Panel en el dashboard y export JSON.
- [ ] Sirve para medir el criterio de salida (intervenciones por proyecto).

### F8-11 · Contenedor por sesión — P2 · L

- [ ] Cada corrida en un contenedor con solo su clon montado, sin acceso al resto de la máquina.
- [ ] Mismo rendimiento razonable para tareas con GPU o Chrome (medir antes de decidir).

### F8-12 · Proyectos en producción — P1 · M

Un proyecto en `maintenance` ya tiene usuarios: cada cambio debe respetar lo publicado. Caso de
prueba: **article-voice** (0.1.0 en npm, landing en GitHub Pages).

- [ ] El prompt del constructor sabe que el proyecto está publicado (versión en npm, URL de la
      landing) y no rompe la API pública sin un changeset `major` y una nota de migración.
- [ ] Cada cambio que afecta al paquete lleva su changeset; los cambios solo de docs o de landing no.
- [ ] Después de publicar, la fábrica comprueba el resultado en producción (Pages desplegada, la
      versión de npm instala) y abre un issue p0 si algo quedó roto.
- [ ] Prueba: issues de mantenimiento reales en article-voice (empezando por la landing en móvil)
      resueltos sin intervención.

## Orden sugerido

1. **Semana 1:** F8-00, F8-01, F8-02, F8-03. Con esto ya no se pierde trabajo, no se publica nada
   por error y la fábrica no se para por cuota.
2. **Semana 2:** F8-04, F8-05, F8-06, F8-07, F8-08.
3. **Si sobra tiempo:** F8-09; F8-10 y F8-11 pasan al siguiente sprint.

## Prueba de salida

Crear un proyecto nuevo desde una idea, de tamaño parecido a article-voice, y dejarlo correr hasta
`maintenance` llevando la cuenta de las intervenciones. Pasa si:

- No hubo que rescatar código, reiniciar el servidor ni editar workflows a mano.
- Toda acción humana salió de la bandeja "acciones humanas" (F8-02).
- La fábrica no estuvo parada más de 1 h por cuota mientras había otro agente disponible.
