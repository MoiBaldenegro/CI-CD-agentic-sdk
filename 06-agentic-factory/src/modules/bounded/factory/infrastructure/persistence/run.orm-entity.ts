import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { ProjectOrmEntity } from './project.orm-entity';

@Entity({ name: 'runs' })
export class RunOrmEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'project_id', type: 'uuid' })
  projectId!: string;

  @ManyToOne(() => ProjectOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'project_id' })
  project?: ProjectOrmEntity;

  @Column({ type: 'varchar', length: 20 })
  agent!: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model!: string | null;

  @Column({ type: 'text' })
  prompt!: string;

  @Column({ type: 'varchar', length: 20 })
  status!: string;

  @Column({ name: 'session_id', type: 'varchar', length: 100, nullable: true })
  sessionId!: string | null;

  @Column({ name: 'result_text', type: 'text', nullable: true })
  resultText!: string | null;

  @Column({ type: 'text', nullable: true })
  error!: string | null;

  @Column({ name: 'cost_usd', type: 'double precision', nullable: true })
  costUsd!: number | null;

  @Column({ name: 'event_count', type: 'int', default: 0 })
  eventCount!: number;

  @Column({ name: 'issue_number', type: 'int', nullable: true })
  issueNumber!: number | null;

  @Column({ name: 'commit_sha', type: 'varchar', length: 40, nullable: true })
  commitSha!: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  role!: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  outcome!: string | null;

  @Column({ name: 'started_at', type: 'timestamptz', default: () => 'now()' })
  startedAt!: Date;

  @Column({ name: 'finished_at', type: 'timestamptz', nullable: true })
  finishedAt!: Date | null;
}
