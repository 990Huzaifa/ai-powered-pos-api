import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryGeneratedColumn,
} from 'typeorm';

@Entity({ name: 'whatsapp_quarantine_events' })
export class WhatsappQuarantineEvent {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', nullable: true })
    phoneNumberId: string | null;

    @Column({ unique: true })
    dedupeKey: string;

    @Column({ type: 'jsonb' })
    payload: Record<string, unknown>;

    @Column()
    reason: string;

    @Column({ type: 'timestamptz' })
    receivedAt: Date;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
