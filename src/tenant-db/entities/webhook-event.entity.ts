import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { WebhookEventStatus } from '../enums';

@Entity({ name: 'webhook_events' })
@Index('IDX_webhook_events_status_received_at', ['status', 'receivedAt'])
export class WebhookEvent {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    source: string;

    @Column({ unique: true })
    dedupeKey: string;

    @Column({ type: 'jsonb' })
    payload: Record<string, unknown>;

    @Column({
        type: 'enum',
        enum: WebhookEventStatus,
        enumName: 'webhook_events_status_enum',
        default: WebhookEventStatus.RECEIVED,
    })
    status: WebhookEventStatus;

    @Column({ type: 'int', default: 0 })
    attempts: number;

    @Column({ type: 'timestamptz' })
    receivedAt: Date;

    @Column({ type: 'timestamptz', nullable: true })
    processedAt: Date | null;

    @Column({ type: 'text', nullable: true })
    lastError: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
