import type { FactorySettings } from 'lib/factory';

/** Reglas del orquestador y de GitHub (ver .env.example). */
export function resolveFactorySettings(): FactorySettings {
  return {
    githubEnabled: process.env.FACTORY_GITHUB?.trim() !== 'false',
    orchestrator: {
      enabled: process.env.ORCHESTRATOR_ENABLED?.trim() !== 'false',
      pollMs: positive('POLL_INTERVAL_MS', 60_000),
      maxConcurrent: positive('MAX_CONCURRENT_RUNS', 1),
      maxRunsPerProjectPerDay: positive('MAX_RUNS_PER_PROJECT_PER_DAY', 20),
      maxOpenIssues: positive('MAX_OPEN_ISSUES', 20),
      rateLimitPauseAt: Math.min(1, positive('RATE_LIMIT_PAUSE_AT', 0.9)),
      maxAttempts: positive('MAX_ATTEMPTS', 2),
      maxIdleRuns: positive('MAX_IDLE_RUNS', 3),
      autoTriage: process.env.AUTO_TRIAGE?.trim() !== 'false',
      agentCooldownMs: positive('AGENT_COOLDOWN_MS', 30 * 60 * 1_000),
    },
  };
}

function positive(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
