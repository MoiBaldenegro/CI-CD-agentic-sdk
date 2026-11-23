import { DomainValidationError } from '../../exceptions/DomainValidationError';
import { InvalidStateTransitionError } from '../../exceptions/InvalidStateTransitionError';
import { AgentKind } from '../agent/AgentKind.vo';
import { IssuePriority } from '../issue/IssuePriority.vo';
import { IssueRole } from '../issue/IssueRole.vo';
import { IssueStatus } from '../issue/IssueStatus.vo';
import { ProjectName } from '../project/ProjectName.vo';
import { ProjectPhase } from '../project/ProjectPhase.vo';
import { ProjectSlug } from '../project/ProjectSlug.vo';
import { RepositoryRef } from '../project/RepositoryRef.vo';
import { SecretName } from '../project/SecretName.vo';
import { RunOutcome } from '../run/RunOutcome.vo';
import { RunStatus } from '../run/RunStatus.vo';

describe('ProjectSlug', () => {
  it('normaliza acentos y símbolos', () => {
    expect(ProjectSlug.fromName('  Mi Proyecto Ñandú!! ').value).toBe(
      'mi-proyecto-nandu',
    );
  });

  it('rechaza nombres sin letras ni números', () => {
    expect(() => ProjectSlug.fromName('***')).toThrow(DomainValidationError);
  });
});

describe('ProjectName.fromIdea', () => {
  it('saca un nombre corto de la frase', () => {
    expect(
      ProjectName.fromIdea(
        'Quiero una app que convierta recetas en listas de compras. Debe...',
      ).value,
    ).toBe('convierta recetas en listas de compras');
    expect(ProjectName.fromIdea('Un bot de Telegram para gastos').value).toBe(
      'Un bot de Telegram para gastos',
    );
  });
});

describe('ProjectPhase', () => {
  it('la fábrica solo avanza hacia adelante', () => {
    expect(ProjectPhase.discovery().canAdvanceTo(ProjectPhase.planning())).toBe(
      true,
    );
    expect(
      ProjectPhase.planning().canAdvanceTo(ProjectPhase.maintenance()),
    ).toBe(true);
    expect(
      ProjectPhase.building().canAdvanceTo(ProjectPhase.maintenance()),
    ).toBe(true);
    expect(() =>
      ProjectPhase.maintenance().assertCanAdvanceTo(ProjectPhase.building()),
    ).toThrow(InvalidStateTransitionError);
  });

  it('solo construcción genera trabajo; mantenimiento no abre issues solo', () => {
    expect(ProjectPhase.building().generatesWork()).toBe(true);
    expect(ProjectPhase.planning().generatesWork()).toBe(false);
    expect(ProjectPhase.maintenance().opensFollowUpIssues()).toBe(false);
  });

  it('rechaza fases desconocidas', () => {
    expect(() => ProjectPhase.from('rara')).toThrow(DomainValidationError);
  });
});

describe('IssueStatus / IssueRole / IssuePriority', () => {
  it('leen las etiquetas del issue', () => {
    expect(
      IssueStatus.fromLabels(['type:bug', 'factory:needs-human'])?.value,
    ).toBe('needs-human');
    expect(IssueStatus.fromLabels(['factory:ignore'])).toBeNull();
    expect(IssueRole.fromLabels(['role:planner']).value).toBe('planner');
    expect(IssueRole.fromLabels([]).label).toBeNull();
    expect(IssuePriority.fromLabels([]).value).toBe('p2');
    expect(IssuePriority.from('p9').value).toBe('p2');
  });

  it('needs-human, review y blocked requieren a una persona', () => {
    expect(IssueStatus.needsHuman().needsAttention()).toBe(true);
    expect(IssueStatus.review().needsAttention()).toBe(true);
    expect(IssueStatus.ready().needsAttention()).toBe(false);
  });
});

describe('otros value objects', () => {
  it('RepositoryRef valida y arma URLs', () => {
    const repo = RepositoryRef.from('dueno-ok', 'repo.x');
    expect(repo.cloneUrl).toBe('https://github.com/dueno-ok/repo.x.git');
    expect(repo.baseBranch).toBe('main');
    expect(() => RepositoryRef.from('dueño', 'r')).toThrow(
      DomainValidationError,
    );
    expect(() => RepositoryRef.from('..', 'r')).toThrow(DomainValidationError);
    expect(() => RepositoryRef.from('o', 'r/../x')).toThrow(
      DomainValidationError,
    );
  });

  it('SecretName exige MAYUSCULAS y valores de una línea', () => {
    expect(SecretName.from('API_TOKEN').value).toBe('API_TOKEN');
    expect(() => SecretName.from('mal nombre')).toThrow(DomainValidationError);
    expect(SecretName.assertValue(undefined)).toBeNull();
    expect(() => SecretName.assertValue('a\nb')).toThrow(DomainValidationError);
  });

  it('AgentKind: solo Claude Code usa la ventana de la suscripción', () => {
    expect(AgentKind.from('claude-code').usesClaudeSubscription()).toBe(true);
    expect(AgentKind.from('opencode').usesClaudeSubscription()).toBe(false);
    expect(AgentKind.optional(null)).toBeNull();
    expect(() => AgentKind.from('gpt')).toThrow(DomainValidationError);
  });

  it('RunStatus y RunOutcome', () => {
    expect(() =>
      RunStatus.succeeded().assertTransitionTo(RunStatus.failed()),
    ).toThrow(InvalidStateTransitionError);
    expect(RunOutcome.isRecoverableFailure('tests-failed')).toBe(true);
    expect(RunOutcome.isRecoverableFailure('needs-human')).toBe(false);
    expect(RunOutcome.isRecoverableFailure(null)).toBe(false);
  });
});
