/** El recurso existe o está ocupado (proyecto duplicado, corrida en curso). */
export class ResourceConflictError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ResourceConflictError';
    this.code = code;
  }
}
