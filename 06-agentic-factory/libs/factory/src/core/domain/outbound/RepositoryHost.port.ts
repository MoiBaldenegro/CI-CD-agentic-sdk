import type { RepositoryRef } from '../value-objects/project/RepositoryRef.vo.js';

export interface SecretFinding {
  readonly file: string;
  readonly kind: string;
}

export interface PublishResult {
  /** Commit publicado en la rama base (null si no hubo nada que publicar). */
  readonly commitSha: string | null;
  /** Hubo cambios del agente en esta corrida. */
  readonly changed: boolean;
  /** Autores de commits de la corrida que no son la identidad de la fábrica. */
  readonly foreignAuthors: string[];
  /** Secretos detectados en el diff: si hay, NO se hizo push. */
  readonly secrets: SecretFinding[];
}

/** Repos remotos y el clon local de cada proyecto (git + gh). */
export interface RepositoryHost {
  /** Dueño por defecto de los repos nuevos (config o sesión de gh). */
  defaultOwner(): Promise<string>;
  /** Crea el repo si no existe. */
  ensureRepository(
    repo: RepositoryRef,
    options: { visibility: 'private' | 'public'; description: string },
  ): Promise<{ url: string; created: boolean }>;
  /** Deja el clon idéntico a origin/<base> (lo local se descarta). */
  sync(directory: string, repo: RepositoryRef): Promise<void>;
  headSha(directory: string): Promise<string | null>;
  /** Commitea lo pendiente, escanea secretos y hace push a la rama base. */
  publish(
    directory: string,
    repo: RepositoryRef,
    message: string,
    startSha: string | null,
    knownSecrets?: readonly string[],
  ): Promise<PublishResult>;
}
