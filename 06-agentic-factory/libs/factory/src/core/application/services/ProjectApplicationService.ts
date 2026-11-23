import type { IssueCommentPrimitives } from '../../domain/Issue.entity.js';
import type {
  ProjectPrimitives,
  ProjectSettingsChange,
} from '../../domain/Project.entity.js';
import type { SecretName } from '../../domain/value-objects/project/SecretName.vo.js';
import type {
  CreateProjectIssueCommand,
  CreateProjectIssueUseCase,
} from '../use-cases/issues/CreateProjectIssue.use-case.js';
import type { GetIssueCommentsUseCase } from '../use-cases/issues/GetIssueComments.use-case.js';
import type {
  IssueView,
  ListProjectIssuesUseCase,
} from '../use-cases/issues/ListProjectIssues.use-case.js';
import type { CloseIssueUseCase } from '../use-cases/issues/CloseIssue.use-case.js';
import type { ResumeIssueUseCase } from '../use-cases/issues/ResumeIssue.use-case.js';
import type {
  CreateProjectCommand,
  CreateProjectUseCase,
} from '../use-cases/projects/CreateProject.use-case.js';
import type {
  CreateProjectFromIdeaCommand,
  CreateProjectFromIdeaResult,
  CreateProjectFromIdeaUseCase,
} from '../use-cases/projects/CreateProjectFromIdea.use-case.js';
import type { GetProjectUseCase } from '../use-cases/projects/GetProject.use-case.js';
import type { ListProjectSecretsUseCase } from '../use-cases/projects/ListProjectSecrets.use-case.js';
import type { ListProjectsUseCase } from '../use-cases/projects/ListProjects.use-case.js';
import type { SetProjectSecretUseCase } from '../use-cases/projects/SetProjectSecret.use-case.js';
import type { UpdateProjectUseCase } from '../use-cases/projects/UpdateProject.use-case.js';

export class ProjectApplicationService {
  constructor(
    private readonly createProjectUseCase: CreateProjectUseCase,
    private readonly createProjectFromIdeaUseCase: CreateProjectFromIdeaUseCase,
    private readonly getProjectUseCase: GetProjectUseCase,
    private readonly listProjectsUseCase: ListProjectsUseCase,
    private readonly updateProjectUseCase: UpdateProjectUseCase,
    private readonly listProjectSecretsUseCase: ListProjectSecretsUseCase,
    private readonly setProjectSecretUseCase: SetProjectSecretUseCase,
    private readonly listProjectIssuesUseCase: ListProjectIssuesUseCase,
    private readonly createProjectIssueUseCase: CreateProjectIssueUseCase,
    private readonly getIssueCommentsUseCase: GetIssueCommentsUseCase,
    private readonly resumeIssueUseCase: ResumeIssueUseCase,
    private readonly closeIssueUseCase: CloseIssueUseCase,
  ) {}

  createProject(command: CreateProjectCommand): Promise<ProjectPrimitives> {
    return this.createProjectUseCase.execute(command);
  }

  createProjectFromIdea(
    command: CreateProjectFromIdeaCommand,
  ): Promise<CreateProjectFromIdeaResult> {
    return this.createProjectFromIdeaUseCase.execute(command);
  }

  getProject(slug: string): Promise<ProjectPrimitives> {
    return this.getProjectUseCase.execute(slug);
  }

  listProjects(): Promise<ProjectPrimitives[]> {
    return this.listProjectsUseCase.execute();
  }

  updateProject(
    slug: string,
    change: ProjectSettingsChange,
  ): Promise<ProjectPrimitives> {
    return this.updateProjectUseCase.execute(slug, change);
  }

  listSecrets(slug: string): Promise<string[]> {
    return this.listProjectSecretsUseCase.execute(slug);
  }

  setSecret(
    slug: string,
    name: SecretName,
    value: string | null,
  ): Promise<string[]> {
    return this.setProjectSecretUseCase.execute(slug, name, value);
  }

  listIssues(slug: string, fresh = false): Promise<IssueView[]> {
    return this.listProjectIssuesUseCase.execute(slug, fresh);
  }

  createIssue(
    slug: string,
    command: CreateProjectIssueCommand,
  ): Promise<{ number: number }> {
    return this.createProjectIssueUseCase.execute(slug, command);
  }

  issueComments(
    slug: string,
    number: number,
  ): Promise<IssueCommentPrimitives[]> {
    return this.getIssueCommentsUseCase.execute(slug, number);
  }

  resumeIssue(
    slug: string,
    number: number,
    comment: string | null,
  ): Promise<{ number: number; status: string }> {
    return this.resumeIssueUseCase.execute(slug, number, comment);
  }

  closeIssue(
    slug: string,
    number: number,
    comment: string | null,
  ): Promise<{ number: number; status: 'closed' }> {
    return this.closeIssueUseCase.execute(slug, number, comment);
  }
}
