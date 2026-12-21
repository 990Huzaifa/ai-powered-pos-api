import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { OutboxEventStatus } from '../enums';

@Entity({ name: 'outbox_events' })
@Index('IDX_outbox_events_status_next_attempt', ['status', 'nextAttemptAt'])
export class OutboxEvent {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    eventType: string;

    @Column({ type: 'uuid' })
    aggregateId: string;

    @Column({ unique: true })
    dedupeKey: string;

    @Column({ type: 'jsonb' })
    payload: Record<string, unknown>;

    @Column({
        type: 'enum',
        enum: OutboxEventStatus,
        enumName: 'outbox_events_status_enum',
        default: OutboxEventStatus.PENDING,
    })
    status: OutboxEventStatus;

    @Column({ type: 'int', default: 0 })
    attempts: number;

    @Column({ type: 'timestamptz' })
    nextAttemptAt: Date;

    @Column({ type: 'timestamptz', nullable: true })
    sentAt: Date | null;

    @Column({ type: 'text', nullable: true })
    lastError: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
