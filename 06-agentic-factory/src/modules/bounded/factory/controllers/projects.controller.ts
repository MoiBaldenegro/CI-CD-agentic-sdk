import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ProjectApplicationService,
  ProjectName,
  RunApplicationService,
  SecretName,
} from 'lib/factory';
import {
  agentOf,
  issueNumberOf,
  issueTypeOf,
  nameOf,
  optionalBoolean,
  optionalText,
  phaseOf,
  priorityOf,
  requiredText,
  visibilityOf,
  type AutopilotRequest,
  type CreateIssueRequest,
  type CreateProjectFromIdeaRequest,
  type CreateProjectRequest,
  type ResumeIssueRequest,
  type SetSecretRequest,
  type StartRunRequest,
  type UpdateProjectRequest,
} from './factory.dto';

@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projectApplicationService: ProjectApplicationService,
    private readonly runApplicationService: RunApplicationService,
  ) {}

  @Get()
  list() {
    return this.projectApplicationService.listProjects();
  }

  @Post()
  create(@Body() body: CreateProjectRequest = {}) {
    return this.projectApplicationService.createProject({
      name: nameOf(body.name),
      github: body.github !== false,
      owner: optionalText(body.owner, 'owner'),
      repo: optionalText(body.repo, 'repo'),
      visibility: visibilityOf(body.visibility),
      agent: agentOf(body.agent),
      phase: phaseOf(body.phase),
      autopilot: optionalBoolean(body.autopilot, 'autopilot'),
    });
  }

  /** "Quiero un proyecto que haga X": repo, fase discovery y autopilot. */
  @Post('from-idea')
  fromIdea(@Body() body: CreateProjectFromIdeaRequest = {}) {
    const name = optionalText(body.name, 'name');
    return this.projectApplicationService.createProjectFromIdea({
      idea: requiredText(body.idea, 'idea'),
      name: name === null ? null : ProjectName.from(name),
      owner: optionalText(body.owner, 'owner'),
      visibility: visibilityOf(body.visibility),
      agent: agentOf(body.agent),
    });
  }

  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.projectApplicationService.getProject(slug);
  }

  @Patch(':slug')
  update(@Param('slug') slug: string, @Body() body: UpdateProjectRequest = {}) {
    return this.projectApplicationService.updateProject(slug, {
      autopilot: optionalBoolean(body.autopilot, 'autopilot'),
      agent: body.agent === undefined ? undefined : agentOf(body.agent),
      phase: phaseOf(body.phase),
    });
  }

  @Post(':slug/autopilot')
  @HttpCode(HttpStatus.OK)
  autopilot(@Param('slug') slug: string, @Body() body: AutopilotRequest = {}) {
    return this.projectApplicationService.updateProject(slug, {
      autopilot: optionalBoolean(body.enabled ?? null, 'enabled'),
    });
  }

  @Get(':slug/issues')
  listIssues(@Param('slug') slug: string, @Query('fresh') fresh?: string) {
    return this.projectApplicationService.listIssues(slug, fresh === '1');
  }

  /** Issue listo para la fábrica, desde el dashboard. */
  @Post(':slug/issues')
  createIssue(
    @Param('slug') slug: string,
    @Body() body: CreateIssueRequest = {},
  ) {
    return this.projectApplicationService.createIssue(slug, {
      title: requiredText(body.title, 'title'),
      body: optionalText(body.body, 'body') ?? '',
      type: issueTypeOf(body.type),
      priority: priorityOf(body.priority),
    });
  }

  @Get(':slug/issues/:number/comments')
  issueComments(@Param('slug') slug: string, @Param('number') number: string) {
    return this.projectApplicationService.issueComments(
      slug,
      issueNumberOf(number),
    );
  }

  /** Bandeja "te necesitan": responde (comentario opcional) y el issue vuelve a la cola. */
  @Post(':slug/issues/:number/resume')
  @HttpCode(HttpStatus.OK)
  resumeIssue(
    @Param('slug') slug: string,
    @Param('number') number: string,
    @Body() body: ResumeIssueRequest = {},
  ) {
    return this.projectApplicationService.resumeIssue(
      slug,
      issueNumberOf(number),
      optionalText(body.comment, 'comment'),
    );
  }

  /** Bandeja "te necesitan": la persona decide que no se hace; comentario opcional y se cierra. */
  @Post(':slug/issues/:number/close')
  @HttpCode(HttpStatus.OK)
  closeIssue(
    @Param('slug') slug: string,
    @Param('number') number: string,
    @Body() body: ResumeIssueRequest = {},
  ) {
    return this.projectApplicationService.closeIssue(
      slug,
      issueNumberOf(number),
      optionalText(body.comment, 'comment'),
    );
  }

  /** Nombres de los secretos (los valores nunca salen de la máquina). */
  @Get(':slug/secrets')
  secrets(@Param('slug') slug: string) {
    return this.projectApplicationService.listSecrets(slug);
  }

  @Put(':slug/secrets/:name')
  setSecret(
    @Param('slug') slug: string,
    @Param('name') name: string,
    @Body() body: SetSecretRequest = {},
  ) {
    return this.projectApplicationService.setSecret(
      slug,
      SecretName.from(name),
      SecretName.assertValue(body.value),
    );
  }

  @Get(':slug/runs')
  listRuns(@Param('slug') slug: string) {
    return this.runApplicationService.listProjectRuns(slug);
  }

  @Post(':slug/runs')
  @HttpCode(HttpStatus.ACCEPTED)
  startRun(@Param('slug') slug: string, @Body() body: StartRunRequest = {}) {
    return this.runApplicationService.startRun(slug, {
      prompt: requiredText(body.prompt, 'prompt'),
      agent: agentOf(body.agent),
      model: optionalText(body.model, 'model'),
    });
  }
}
