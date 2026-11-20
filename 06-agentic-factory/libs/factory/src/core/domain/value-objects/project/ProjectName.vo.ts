import { DomainValidationError } from '../../exceptions/DomainValidationError.js';
import { ValueObject } from '../ValueObject.js';

const MAX_LENGTH = 200;

interface ProjectNameProps extends Record<string, unknown> {
  readonly value: string;
}

export class ProjectName extends ValueObject<ProjectNameProps> {
  private constructor(value: string) {
    super({ value });
  }

  static from(value: unknown): ProjectName {
    const name = typeof value === 'string' ? value.trim() : '';
    if (name.length === 0 || name.length > MAX_LENGTH) {
      throw new DomainValidationError(
        'PROJECT_NAME_INVALID',
        `Project name is required (max ${MAX_LENGTH} characters)`,
        { value },
      );
    }
    return new ProjectName(name);
  }

  /**
   * Nombre corto a partir de una idea en lenguaje natural:
   * "Quiero una app que convierta recetas en listas..." → "convierta recetas en listas...".
   */
  static fromIdea(idea: string, now = new Date()): ProjectName {
    const cleaned = idea
      .trim()
      .replace(
        /^(quiero|necesito|haz|crea|hazme|créame|construye)\s+(iniciar\s+)?((una|un)\s+)?((proyecto|app|aplicaci[oó]n|herramienta|sistema)\s+)?((que|para|de)\s+)?/i,
        '',
      )
      .split(/[.\n]/)[0];
    const words = cleaned.split(/\s+/).filter(Boolean).slice(0, 6).join(' ');
    return ProjectName.from(
      words || `proyecto ${now.toISOString().slice(0, 10)}`,
    );
  }

  get value(): string {
    return this.props.value;
  }

  override toString(): string {
    return this.props.value;
  }
}
