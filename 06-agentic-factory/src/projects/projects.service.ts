import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { mkdir } from 'node:fs/promises';
import { Repository } from 'typeorm';
import { ensureMemoryFiles } from '../agents/memory-protocol';
import { ProjectEntity } from '../persistence/entities';
import { resolveInside, toSlug } from '../workspace/workspace';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(ProjectEntity)
    private readonly projects: Repository<ProjectEntity>,
  ) {}

  async create(name: unknown): Promise<ProjectEntity> {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    if (cleanName.length === 0 || cleanName.length > 200) {
      throw new BadRequestException('name es requerido (máx. 200 caracteres)');
    }

    const slug = toSlug(cleanName);
    if (slug.length === 0) {
      throw new BadRequestException('name debe tener letras o números');
    }
    if (await this.projects.exist({ where: { slug } })) {
      throw new ConflictException(`Ya existe el proyecto "${slug}"`);
    }

    const directory = resolveInside(slug);
    await mkdir(directory, { recursive: true });
    await ensureMemoryFiles(directory, cleanName);

    return this.projects.save(
      this.projects.create({ slug, name: cleanName, directory: slug }),
    );
  }

  list(): Promise<ProjectEntity[]> {
    return this.projects.find({ order: { createdAt: 'DESC' } });
  }

  async get(slug: string): Promise<ProjectEntity> {
    const project = await this.projects.findOne({ where: { slug } });
    if (!project) {
      throw new NotFoundException(`No existe el proyecto "${slug}"`);
    }
    return project;
  }

  /** Ruta absoluta del proyecto, validada dentro de work-directory. */
  directoryOf(project: ProjectEntity): string {
    return resolveInside(project.directory);
  }
}
