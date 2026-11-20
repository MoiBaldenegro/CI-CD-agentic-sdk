export interface OrchestratorSettings {
  readonly enabled: boolean;
  readonly pollMs: number;
  readonly maxConcurrent: number;
  readonly maxRunsPerProjectPerDay: number;
  readonly maxOpenIssues: number;
  /** Fracción de la ventana de la suscripción a partir de la cual se pausa. */
  readonly rateLimitPauseAt: number;
  /** Intentos fallidos de un issue antes de pedir ayuda humana. */
  readonly maxAttempts: number;
  /** Corridas seguidas sin cambios que pausan el proyecto. */
  readonly maxIdleRuns: number;
  /** Tomar issues abiertos por personas (sin etiqueta factory:*). */
  readonly autoTriage: boolean;
  /** Tras una corrida sin respuesta del proveedor, no se usa ese agente durante este tiempo. */
  readonly agentCooldownMs: number;
}

export interface FactorySettings {
  /** false = los proyectos nuevos son solo locales. */
  readonly githubEnabled: boolean;
  readonly orchestrator: OrchestratorSettings;
}
