import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { RefundStatus } from '../enums';
import { Payment } from './payment.entity';

@Entity({ name: 'refunds' })
@Check('CHK_refunds_amount', '"amount" >= 0')
export class Refund {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Payment, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'paymentId' })
    payment: Payment;

    @Column({ type: 'bigint' })
    amount: string;

    @Column({ type: 'text' })
    reason: string;

    @Column({
        type: 'enum',
        enum: RefundStatus,
        enumName: 'refunds_status_enum',
    })
    status: RefundStatus;

    @Column({ type: 'varchar', nullable: true })
    providerRef: string | null;

    @Column({ unique: true })
    idempotencyKey: string;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
