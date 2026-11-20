import { DomainValidationError } from '../../exceptions/DomainValidationError.js';
import { ValueObject } from '../ValueObject.js';

const SEGMENT = /^[A-Za-z0-9._-]+$/;

interface RepositoryRefProps extends Record<string, unknown> {
  readonly owner: string;
  readonly name: string;
  readonly baseBranch: string;
}

/** Repo de GitHub de un proyecto. */
export class RepositoryRef extends ValueObject<RepositoryRefProps> {
  private constructor(props: RepositoryRefProps) {
    super(props);
  }

  static from(owner: string, name: string, baseBranch = 'main'): RepositoryRef {
    assertSegment('REPOSITORY_OWNER_INVALID', 'owner', owner);
    assertSegment('REPOSITORY_NAME_INVALID', 'name', name);
    if (!/^[A-Za-z0-9._/-]+$/.test(baseBranch) || baseBranch.includes('..')) {
      throw new DomainValidationError(
        'REPOSITORY_BRANCH_INVALID',
        'Repository base branch is invalid',
        { baseBranch },
      );
    }
    return new RepositoryRef({ owner, name, baseBranch });
  }

  get owner(): string {
    return this.props.owner;
  }

  get name(): string {
    return this.props.name;
  }

  get baseBranch(): string {
    return this.props.baseBranch;
  }

  get fullName(): string {
    return `${this.props.owner}/${this.props.name}`;
  }

  get cloneUrl(): string {
    return `https://github.com/${this.fullName}.git`;
  }

  get webUrl(): string {
    return `https://github.com/${this.fullName}`;
  }
}

function assertSegment(code: string, field: string, value: string): void {
  if (!SEGMENT.test(value) || /^\.+$/.test(value)) {
    throw new DomainValidationError(code, `Repository ${field} is invalid`, {
      value,
    });
  }
}
