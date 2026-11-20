import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { existsSync } from 'node:fs';
import { appendFile, mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Repository } from 'typeorm';
import { isAgentKind } from '../agents/agents.module';
import { ensureMemoryFiles } from '../agents/memory-protocol';
import { ghExecutable, run } from '../github/exec';
import { GitHubIssues } from '../github/github-issues';
import { GitWorkspace } from '../github/git-workspace';
import { ProjectEntity } from '../persistence/entities';
import { resolveInside, toSlug } from '../workspace/workspace';

export interface CreateProjectInput {
  readonly name?: unknown;
  /** false = proyecto solo local. Por defecto, repo en GitHub. */
  readonly github?: unknown;
  readonly owner?: unknown;
  /** Nombre del repo (por defecto, el slug). Si ya existe, se usa. */
  readonly repo?: unknown;
  readonly visibility?: unknown;
  readonly agent?: unknown;
}

const SEGMENT = /^[A-Za-z0-9._-]+$/;

@Injectable()
export class ProjectsService {
  private readonly logger = new Logger(ProjectsService.name);
  private ownerCache: string | null = null;

  constructor(
    @InjectRepository(ProjectEntity)
    private readonly projects: Repository<ProjectEntity>,
    private readonly git: GitWorkspace,
    private readonly issues: GitHubIssues,
  ) {}

  async create(input: CreateProjectInput): Promise<ProjectEntity> {
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    if (name.length === 0 || name.length > 200) {
      throw new BadRequestException('name es requerido (máx. 200 caracteres)');
    }
    const slug = toSlug(name);
    if (slug.length === 0) {
      throw new BadRequestException('name debe tener letras o números');
    }
    if (input.agent !== undefined && !isAgentKind(input.agent)) {
      throw new BadRequestException('agent debe ser "claude-code" u "opencode"');
    }
    if (await this.projects.exist({ where: { slug } })) {
      throw new ConflictException(`Ya existe el proyecto "${slug}"`);
    }

    const directory = resolveInside(slug);
    if (existsSync(directory) && (await readdir(directory)).length > 0) {
      throw new ConflictException(`La carpeta work-directory/${slug} ya existe y no está vacía`);
    }

    const useGitHub =
      input.github !== false && process.env.FACTORY_GITHUB?.trim() !== 'false';

    if (!useGitHub) {
      await mkdir(directory, { recursive: true });
      await ensureMemoryFiles(directory, name);
      return this.projects.save(
        this.projects.create({
          slug,
          name,
          directory: slug,
          agent: isAgentKind(input.agent) ? input.agent : null,
        }),
      );
    }

    const owner = optionalSegment(input.owner, 'owner') ?? (await this.defaultOwner());
    const repoName = optionalSegment(input.repo, 'repo') ?? slug;
    if (!owner) {
      throw new BadRequestException('No se pudo saber el dueño del repo: define owner o GITHUB_OWNER');
    }
    const visibility = input.visibility === 'public' ? 'public' : 'private';
    const baseBranch = 'main';

    const { url, created } = await this.git.ensureRepository(
      { owner, name: repoName },
      { visibility, description: `${name} · Agentic Factory` },
    );
    const remoteUrl = `https://github.com/${owner}/${repoName}.git`;

    // Clon + memoria + .gitignore de la fábrica, publicado en main.
    await this.git.sync(directory, remoteUrl, baseBranch);
    const startSha = await this.git.headSha(directory);
    await ensureMemoryFiles(directory, name);
    await ensureIgnored(directory, '.factory/outbox/');
    await this.git.publish(directory, baseBranch, 'chore: inicializa la fábrica', startSha);
    await this.issues.ensureLabels({ owner, name: repoName });

    this.logger.log(`Proyecto ${slug} → ${url} (${created ? 'repo nuevo' : 'repo existente'})`);

    return this.projects.save(
      this.projects.create({
        slug,
        name,
        directory: slug,
        repoOwner: owner,
        repoName,
        repoUrl: remoteUrl,
        baseBranch,
        autopilot: false,
        agent: isAgentKind(input.agent) ? input.agent : null,
      }),
    );
  }

  list(): Promise<ProjectEntity[]> {
    return this.projects.find({ order: { createdAt: 'DESC' } });
  }

  listAutopilot(): Promise<ProjectEntity[]> {
    return this.projects.find({ where: { autopilot: true }, order: { createdAt: 'ASC' } });
  }

  async get(slug: string): Promise<ProjectEntity> {
    const project = await this.projects.findOne({ where: { slug } });
    if (!project) {
      throw new NotFoundException(`No existe el proyecto "${slug}"`);
    }
    return project;
  }

  async setAutopilot(slug: string, enabled: unknown): Promise<ProjectEntity> {
    return this.update(slug, { autopilot: enabled });
  }

  /** Cambia autopilot y/o agente (null = el de la fábrica). */
  async update(
    slug: string,
    input: { autopilot?: unknown; agent?: unknown },
  ): Promise<ProjectEntity> {
    const project = await this.get(slug);
    if (input.autopilot !== undefined) {
      if (typeof input.autopilot !== 'boolean') {
        throw new BadRequestException('autopilot debe ser true o false');
      }
      if (input.autopilot && !project.repoOwner) {
        throw new BadRequestException('El autopilot necesita un proyecto con repo de GitHub');
      }
      project.autopilot = input.autopilot;
    }
    if (input.agent !== undefined) {
      if (input.agent !== null && !isAgentKind(input.agent)) {
        throw new BadRequestException('agent debe ser "claude-code", "opencode" o null');
      }
      project.agent = input.agent;
    }
    return this.projects.save(project);
  }

  /** Ruta absoluta del proyecto, validada dentro de work-directory. */
  directoryOf(project: ProjectEntity): string {
    return resolveInside(project.directory);
  }

  /** GITHUB_OWNER o el usuario de la sesión de `gh`. */
  async defaultOwner(): Promise<string> {
    const configured = process.env.GITHUB_OWNER?.trim();
    if (configured) return configured;
    if (this.ownerCache === null) {
      this.ownerCache = (await run(ghExecutable(), ['api', 'user', '-q', '.login']).catch(() => '')).trim();
    }
    return this.ownerCache;
  }
}

function optionalSegment(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !SEGMENT.test(value) || /^\.+$/.test(value)) {
    throw new BadRequestException(`${field} inválido`);
  }
  return value;
}

/** Agrega una línea al .gitignore del proyecto si no está. */
export async function ensureIgnored(directory: string, line: string): Promise<void> {
  const path = join(directory, '.gitignore');
  const current = existsSync(path) ? await readFile(path, 'utf8') : '';
  if (current.split(/\r?\n/).some((existing) => existing.trim() === line)) {
    return;
  }
  const prefix = current.length > 0 && !current.endsWith('\n') ? '\n' : '';
  await appendFile(path, `${prefix}${line}\n`, 'utf8');
}
