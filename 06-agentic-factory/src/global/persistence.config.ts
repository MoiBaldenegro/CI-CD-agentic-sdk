export type PersistenceDriver = 'memory' | 'postgres';

/** La fábrica guarda corridas y eventos: por defecto Postgres. */
export function resolvePersistenceDriver(): PersistenceDriver {
  const driver = (process.env.PERSISTENCE ?? 'postgres').toLowerCase();
  return driver === 'memory' ? 'memory' : 'postgres';
}
