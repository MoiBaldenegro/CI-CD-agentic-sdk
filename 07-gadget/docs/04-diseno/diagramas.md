# Diagramas de secuencia y de estados

- **Estado:** Borrador · ⏳ un diagrama por flujo complejo del dominio

Convenciones: Mermaid en el propio Markdown; los participantes usan los nombres de las clases
reales (caso de uso, puerto, adaptador); los errores aparecen con su `code`.

## Flujo de referencia: crear el gadget y ejecutar una operación

```mermaid
sequenceDiagram
  autonumber
  participant U as Código del usuario
  participant I as src/index.ts (createGadget)
  participant C as config (resolveSettings)
  participant K as gadget-core (createCore)
  participant S as XApplicationService
  participant UC as XUseCase
  participant P as Puerto (adaptador)
  U->>I: createGadget(options)
  I->>C: resolver y validar opciones (VOs)
  alt opción inválida
    C-->>U: throw GadgetValidationError(GADGET_INVALID_OPTION)
  end
  I->>K: createCore({ adaptadores, settings })
  K-->>I: servicios de aplicación
  I-->>U: gadget
  U->>S: gadget.operación(input)
  S->>UC: execute(input como VOs)
  UC->>P: puerto.hacerAlgo()
  P-->>UC: resultado
  UC-->>S: Primitives
  S-->>U: resultado público
```

## Diagramas de estados

⏳ Para cada entidad con ciclo de vida (como `ProjectPhase` en 06): estados, transiciones válidas y
el error que produce una transición inválida (`GadgetStateError`).

```mermaid
stateDiagram-v2
  [*] --> ⏳
```

## Flujos del dominio

⏳
