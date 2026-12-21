import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import { Payment } from './payment.entity';

@Entity({ name: 'payment_events' })
@Unique('UQ_payment_events_provider_event', [
    'provider',
    'merchantRef',
    'providerEventId',
])
export class PaymentEvent {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Payment, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'paymentId' })
    payment: Payment | null;

    @Column()
    provider: string;

    @Column()
    merchantRef: string;

    @Column()
    providerEventId: string;

    @Column({ type: 'jsonb' })
    payload: Record<string, unknown>;

    @Column()
    status: string;

    @Column({ type: 'timestamptz' })
    receivedAt: Date;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
