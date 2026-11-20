export interface VerifyResult {
  /** false = no hay suite de tests que correr. */
  readonly ran: boolean;
  readonly ok: boolean;
  readonly command: string | null;
  /** Últimas líneas de la salida (para el comentario del issue). */
  readonly output: string;
}

/** Revisor determinista: corre la suite de tests del proyecto. */
export interface ProjectVerifier {
  verify(
    directory: string,
    options: { signal?: AbortSignal; env?: Record<string, string> },
  ): Promise<VerifyResult>;
}
