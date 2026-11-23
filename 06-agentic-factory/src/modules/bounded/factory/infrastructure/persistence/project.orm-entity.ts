import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ name: 'projects' })
export class ProjectOrmEntity {
  @PrimaryColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 80 })
  slug!: string;

  @Column({ type: 'varchar', length: 200 })
  name!: string;

  /** Ruta relativa a work-directory. */
  @Column({ type: 'varchar', length: 200 })
  directory!: string;

  @Column({ name: 'repo_owner', type: 'varchar', length: 100, nullable: true })
  repoOwner!: string | null;

  @Column({ name: 'repo_name', type: 'varchar', length: 100, nullable: true })
  repoName!: string | null;

  @Column({ name: 'repo_url', type: 'varchar', length: 300, nullable: true })
  repoUrl!: string | null;

  @Column({
    name: 'base_branch',
    type: 'varchar',
    length: 100,
    default: 'main',
  })
  baseBranch!: string;

  @Column({ type: 'boolean', default: false })
  autopilot!: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  agent!: string | null;

  @Column({ type: 'varchar', length: 20, default: 'building' })
  phase!: string;

  @Column({ name: 'paused_reason', type: 'text', nullable: true })
  pausedReason!: string | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
