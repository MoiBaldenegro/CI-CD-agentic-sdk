import { DomainValidationError } from '../../exceptions/DomainValidationError.js';
import { ValueObject } from '../ValueObject.js';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_LENGTH = 80;

interface ProjectSlugProps extends Record<string, unknown> {
  readonly value: string;
}

/** Identificador legible del proyecto; también es su carpeta en work-directory. */
export class ProjectSlug extends ValueObject<ProjectSlugProps> {
  private constructor(value: string) {
    super({ value });
  }

  static from(value: string): ProjectSlug {
    if (value.length > MAX_LENGTH || !SLUG.test(value)) {
      throw new DomainValidationError(
        'PROJECT_SLUG_INVALID',
        'Project slug must be lowercase letters, numbers and dashes',
        { value },
      );
    }
    return new ProjectSlug(value);
  }

  /** "Mi App ñandú" → "mi-app-nandu". */
  static fromName(name: string): ProjectSlug {
    const slug = name
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, MAX_LENGTH)
      .replace(/-+$/g, '');

    if (slug.length === 0) {
      throw new DomainValidationError(
        'PROJECT_NAME_WITHOUT_SLUG',
        'Project name must contain letters or numbers',
        { name },
      );
    }
    return new ProjectSlug(slug);
  }

  get value(): string {
    return this.props.value;
  }

  override toString(): string {
    return this.props.value;
  }
}
