import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { Order } from './order.entity';
import { Restaurant } from './restaurant.entity';

export enum FbrInvoiceKind {
    SALE = 'SALE',
    DEBIT_NOTE = 'DEBIT_NOTE',
}

export enum FbrInvoiceStatus {
    PENDING = 'PENDING',
    POSTED = 'POSTED',
    FAILED = 'FAILED',
    OFFLINE = 'OFFLINE',
}

@Entity({ name: 'fbr_invoices' })
@Index('IDX_fbr_invoices_order_kind', ['order', 'kind'])
@Index('IDX_fbr_invoices_status_created', ['status', 'createdAt'])
export class FbrInvoice {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @ManyToOne(() => Order, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'orderId' })
    order: Order;

    @Column({
        type: 'enum',
        enum: FbrInvoiceKind,
        enumName: 'fbr_invoice_kind_enum',
        default: FbrInvoiceKind.SALE,
    })
    kind: FbrInvoiceKind;

    @Column({
        type: 'enum',
        enum: FbrInvoiceStatus,
        enumName: 'fbr_invoice_status_enum',
        default: FbrInvoiceStatus.PENDING,
    })
    status: FbrInvoiceStatus;

    @Column({ type: 'varchar', nullable: true })
    scenarioId: string | null;

    @Column({ type: 'varchar', nullable: true })
    fbrInvoiceNumber: string | null;

    @Column({ type: 'varchar', nullable: true })
    invoiceRefNo: string | null;

    @Column({ type: 'text', nullable: true })
    reason: string | null;

    @Column({ type: 'text', nullable: true })
    qrDataUrl: string | null;

    @Column({ type: 'jsonb', nullable: true })
    requestPayload: Record<string, unknown> | null;

    @Column({ type: 'jsonb', nullable: true })
    responsePayload: Record<string, unknown> | null;

    @Column({ type: 'text', nullable: true })
    error: string | null;

    @Column({ type: 'int', default: 0 })
    attempts: number;

    @Column({ type: 'timestamptz', nullable: true })
    postedAt: Date | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
