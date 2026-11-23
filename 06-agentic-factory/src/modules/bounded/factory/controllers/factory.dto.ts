import {
  AgentKind,
  DomainValidationError,
  ISSUE_TYPES,
  IssuePriority,
  ProjectName,
  ProjectPhase,
  type IssueType,
} from 'lib/factory';

export interface CreateProjectRequest {
  name?: unknown;
  /** false = proyecto solo local. Por defecto, repo en GitHub. */
  github?: unknown;
  owner?: unknown;
  /** Nombre del repo (por defecto, el slug). Si ya existe, se adopta. */
  repo?: unknown;
  visibility?: unknown;
  agent?: unknown;
  phase?: unknown;
  autopilot?: unknown;
}

export interface CreateProjectFromIdeaRequest {
  idea?: unknown;
  name?: unknown;
  owner?: unknown;
  visibility?: unknown;
  agent?: unknown;
}

export interface UpdateProjectRequest {
  autopilot?: unknown;
  agent?: unknown;
  phase?: unknown;
}

export interface CreateIssueRequest {
  title?: unknown;
  body?: unknown;
  priority?: unknown;
  type?: unknown;
}

export interface ResumeIssueRequest {
  comment?: unknown;
}

export interface SetSecretRequest {
  value?: unknown;
}

export interface StartRunRequest {
  prompt?: unknown;
  agent?: unknown;
  model?: unknown;
}

export interface AutopilotRequest {
  enabled?: unknown;
}

// Conversión de campos de la petición a tipos del dominio.

export function optionalText(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw new DomainValidationError(
      'REQUEST_FIELD_INVALID',
      `${field} must be text`,
    );
  }
  return value.trim() || null;
}

export function requiredText(value: unknown, field: string): string {
  const text = optionalText(value, field);
  if (text === null) {
    throw new DomainValidationError(
      'REQUEST_FIELD_REQUIRED',
      `${field} is required`,
    );
  }
  return text;
}

export function optionalBoolean(
  value: unknown,
  field: string,
): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') {
    throw new DomainValidationError(
      'REQUEST_FIELD_INVALID',
      `${field} must be true or false`,
    );
  }
  return value;
}

export function visibilityOf(value: unknown): 'private' | 'public' {
  return value === 'public' ? 'public' : 'private';
}

export function agentOf(value: unknown): AgentKind | null {
  return AgentKind.optional(value);
}

export function phaseOf(value: unknown): ProjectPhase | undefined {
  return value === undefined ? undefined : ProjectPhase.from(value);
}

export function nameOf(value: unknown): ProjectName {
  return ProjectName.from(value);
}

export function issueTypeOf(value: unknown): IssueType {
  return ISSUE_TYPES.find((type) => type === value) ?? 'feature';
}

export function priorityOf(value: unknown): IssuePriority {
  return IssuePriority.from(value);
}

export function issueNumberOf(value: string): number {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new DomainValidationError(
      'ISSUE_NUMBER_INVALID',
      'Invalid issue number',
    );
  }
  return number;
}

export function seqOf(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 0;
}
