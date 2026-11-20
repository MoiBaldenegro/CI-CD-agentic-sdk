import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('projects')
export class ProjectEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 80 })
  slug: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** Ruta relativa a work-directory. */
  @Column({ type: 'varchar', length: 200 })
  directory: string;

  /** Repo de GitHub (null = proyecto solo local). */
  @Column({ name: 'repo_owner', type: 'varchar', length: 100, nullable: true })
  repoOwner: string | null;

  @Column({ name: 'repo_name', type: 'varchar', length: 100, nullable: true })
  repoName: string | null;

  @Column({ name: 'repo_url', type: 'varchar', length: 300, nullable: true })
  repoUrl: string | null;

  @Column({ name: 'base_branch', type: 'varchar', length: 100, default: 'main' })
  baseBranch: string;

  /** El orquestador toma issues factory:ready de este proyecto. */
  @Column({ type: 'boolean', default: false })
  autopilot: boolean;

  /** Agente por defecto del proyecto (null = el de la fábrica). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  agent: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

export type RunStatus = 'running' | 'succeeded' | 'failed' | 'interrupted';

@Entity('runs')
export class RunEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'project_id', type: 'uuid' })
  projectId: string;

  @ManyToOne(() => ProjectEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project?: ProjectEntity;

  @Column({ type: 'varchar', length: 20 })
  agent: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model: string | null;

  @Column({ type: 'text' })
  prompt: string;

  @Column({ type: 'varchar', length: 20 })
  status: RunStatus;

  @Column({ name: 'session_id', type: 'varchar', length: 100, nullable: true })
  sessionId: string | null;

  @Column({ name: 'result_text', type: 'text', nullable: true })
  resultText: string | null;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ name: 'cost_usd', type: 'double precision', nullable: true })
  costUsd: number | null;

  @Column({ name: 'event_count', type: 'int', default: 0 })
  eventCount: number;

  /** Issue de GitHub que trabajó esta corrida (null = corrida manual). */
  @Column({ name: 'issue_number', type: 'int', nullable: true })
  issueNumber: number | null;

  /** Commit publicado al terminar (proyectos con GitHub). */
  @Column({ name: 'commit_sha', type: 'varchar', length: 40, nullable: true })
  commitSha: string | null;

  @CreateDateColumn({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt: Date | null;
}

@Entity('run_events')
export class RunEventEntity {
  @PrimaryColumn({ name: 'run_id', type: 'uuid' })
  runId: string;

  /** Orden dentro de la corrida (1, 2, 3…). */
  @PrimaryColumn({ type: 'int' })
  seq: number;

  @ManyToOne(() => RunEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'run_id' })
  run?: RunEntity;

  @Column({ type: 'varchar', length: 20 })
  kind: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

export const ENTITIES = [ProjectEntity, RunEntity, RunEventEntity];
