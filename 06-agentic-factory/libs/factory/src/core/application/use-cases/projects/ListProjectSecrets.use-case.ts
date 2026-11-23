import type { ProjectWorkspace } from '../../../domain/outbound/ProjectWorkspace.port.js';
import type { ProjectPersistenceServicePort } from '../../../domain/services/contracts/ProjectPersistenceService.port.js';

/** Nombres de los secretos del proyecto (los valores nunca salen de la máquina). */
export class ListProjectSecretsUseCase {
  constructor(
    private readonly projectPersistenceService: ProjectPersistenceServicePort,
    private readonly workspace: ProjectWorkspace,
  ) {}

  async execute(slug: string): Promise<string[]> {
    const project = await this.projectPersistenceService.getBySlug(slug);
    return [
      ...(await this.workspace.readSecrets(project.directory)).keys(),
    ].sort();
  }
}
