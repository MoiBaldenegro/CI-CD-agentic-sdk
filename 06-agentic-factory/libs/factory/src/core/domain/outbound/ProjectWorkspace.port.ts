/** Carpeta de cada proyecto dentro de work-directory (archivos de la fábrica). */
export interface ProjectWorkspace {
  /** Ruta absoluta, validada dentro de work-directory. */
  resolve(directory: string): string;
  /** La carpeta no existe o está vacía. */
  isEmpty(directory: string): Promise<boolean>;
  /** Memoria, handoff, .gitignore de la fábrica y .factory/project.yml. */
  prepare(
    directory: string,
    project: { name: string; phase: string },
  ): Promise<void>;
  /** Fase escrita en .factory/project.yml (null si no hay). */
  readPhase(directory: string): Promise<string | null>;
  /** .env del proyecto como pares nombre → valor. */
  readSecrets(directory: string): Promise<Map<string, string>>;
  /** value null = borrar. */
  writeSecret(
    directory: string,
    name: string,
    value: string | null,
  ): Promise<void>;
  /** Borra el resultado de una corrida anterior. */
  clearResult(directory: string): Promise<void>;
  /** Lee y borra el resultado que dejó el agente (null si no hay). */
  takeResult(directory: string): Promise<string | null>;
  /** Contenido de un archivo del proyecto (null si no existe). */
  readFile(directory: string, path: string): Promise<string | null>;
}
