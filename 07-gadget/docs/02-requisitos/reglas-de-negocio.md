# Reglas de negocio

- **Estado:** Borrador · ⏳ llegan con la idea

Las reglas se documentan aquí para que no queden enterradas en el código. Cada regla tiene **un
solo dueño en el código**: el value object, la entidad o el servicio de dominio que la aplica.

| ID | Regla | Ejemplo válido | Ejemplo inválido | Dónde vive | Error si se incumple | Prueba |
| --- | --- | --- | --- | --- | --- | --- |
| RN-01 | ⏳ | | | `X.vo.ts` | `GADGET_…` | `X.vo.spec.ts` |

## Reglas para escribirlas

- Una regla = una oración verificable, sin "y" (si tiene "y", son dos reglas).
- Con un ejemplo válido y uno inválido, que se convierten en pruebas.
- Si una regla cambia, cambia aquí primero (en el mismo PR que el código).
