import { Logger } from '@nestjs/common';
import type { FactoryEventPublisher } from '../../../domain/outbound/FactoryEventPublisher.port.js';
import type { ProjectWorkspace } from '../../../domain/outbound/ProjectWorkspace.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';
import type { SecretName } from '../../../domain/value-objects/project/SecretName.vo.js';

/** Crea, reemplaza o borra (value null) un secreto del .env del proyecto. */
export class SetProjectSecretUseCase {
  private readonly logger = new Logger(SetProjectSecretUseCase.name);

  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly workspace: ProjectWorkspace,
    private readonly events: FactoryEventPublisher,
  ) {}

  async execute(
    slug: string,
    name: SecretName,
    value: string | null,
  ): Promise<string[]> {
    const project = await this.projectPersistenceService.getBySlug(slug);
    await this.workspace.writeSecret(project.directory, name.value, value);

    this.logger.log(
      `Secreto ${name.value} ${value === null ? 'borrado' : 'guardado'} en ${slug}`,
    );
    this.events.emit('project.updated', slug, { secret: name.value });
    return [
      ...(await this.workspace.readSecrets(project.directory)).keys(),
    ].sort();
  }
}
