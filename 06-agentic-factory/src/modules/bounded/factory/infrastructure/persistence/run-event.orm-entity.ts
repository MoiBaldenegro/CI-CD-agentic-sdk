import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { RunOrmEntity } from './run.orm-entity';

@Entity({ name: 'run_events' })
export class RunEventOrmEntity {
  @PrimaryColumn({ name: 'run_id', type: 'uuid' })
  runId!: string;

  /** Orden dentro de la corrida (1, 2, 3…). */
  @PrimaryColumn({ type: 'int' })
  seq!: number;

  @ManyToOne(() => RunOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'run_id' })
  run?: RunOrmEntity;

  @Column({ type: 'varchar', length: 20 })
  kind!: string;

  @Column({ type: 'jsonb' })
  payload!: Record<string, unknown>;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt!: Date;
}
