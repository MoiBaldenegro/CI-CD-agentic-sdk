export class ResourceNotFoundError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'ResourceNotFoundError';
    this.code = code;
  }
}
