import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { PaymentMethod, PaymentStatus } from '../enums';
import { MerchantAccount } from './merchant-account.entity';
import { Order } from './order.entity';

@Entity({ name: 'payments' })
@Index('IDX_payments_order_status', ['order', 'status'])
@Index('UQ_payments_provider_reference', ['merchantAccount', 'provider', 'providerReference'], {
    unique: true,
    where: '"providerReference" IS NOT NULL AND "merchantAccountId" IS NOT NULL',
})
@Index('UQ_payments_one_settled_per_order', ['order'], {
    unique: true,
    where: `"status" = 'PAID'`,
})
@Check('CHK_payments_amount', '"amount" >= 0')
export class Payment {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Order, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'orderId' })
    order: Order;

    @ManyToOne(() => MerchantAccount, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'merchantAccountId' })
    merchantAccount: MerchantAccount | null;

    @Column({
        type: 'enum',
        enum: PaymentMethod,
        enumName: 'payment_method_enum',
    })
    method: PaymentMethod;

    @Column({ type: 'varchar', nullable: true })
    provider: string | null;

    @Column({ type: 'varchar', nullable: true })
    providerReference: string | null;

    @Column({ unique: true })
    idempotencyKey: string;

    @Column({ type: 'bigint' })
    amount: string;

    @Column({ default: 'PKR' })
    currency: string;

    @Column({
        type: 'enum',
        enum: PaymentStatus,
        enumName: 'payment_status_enum',
    })
    status: PaymentStatus;

    @Column({ type: 'text', nullable: true })
    checkoutUrl: string | null;

    @Column({ type: 'timestamptz', nullable: true })
    expiresAt: Date | null;

    @Column({ type: 'timestamptz', nullable: true })
    paidAt: Date | null;

    @Column({ type: 'varchar', nullable: true })
    proofKey: string | null;

    @Column({ type: 'varchar', nullable: true })
    proofMime: string | null;

    @Column({ type: 'timestamptz', nullable: true })
    proofReceivedAt: Date | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
