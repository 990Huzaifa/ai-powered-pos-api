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
import { CartStatus, PaymentMethod } from '../enums';
import { Branch } from './branch.entity';
import { Conversation } from './conversation.entity';
import { DeliveryZone } from './delivery-zone.entity';
import { Restaurant } from './restaurant.entity';

@Entity({ name: 'carts' })
@Index('UQ_carts_one_open_per_conversation', ['conversation'], {
    unique: true,
    where: `"status" IN ('ACTIVE', 'CONFIRMED')`,
})
@Check(
    'CHK_carts_amounts',
    '"subtotal" >= 0 AND "discount" >= 0 AND "tax" >= 0 AND "deliveryFee" >= 0 AND "total" >= 0',
)
export class Cart {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Conversation, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'conversationId' })
    conversation: Conversation;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @ManyToOne(() => Branch, { nullable: true, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'branchId' })
    branch: Branch | null;

    @Column({
        type: 'enum',
        enum: CartStatus,
        enumName: 'carts_status_enum',
        default: CartStatus.ACTIVE,
    })
    status: CartStatus;

    @Column({ type: 'int', default: 1 })
    version: number;

    @Column({ type: 'timestamptz' })
    expiresAt: Date;

    @Column({ type: 'jsonb', nullable: true })
    addressSnapshot: Record<string, unknown> | null;

    @ManyToOne(() => DeliveryZone, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'deliveryZoneId' })
    deliveryZone: DeliveryZone | null;

    @Column({
        type: 'enum',
        enum: PaymentMethod,
        enumName: 'payment_method_enum',
        nullable: true,
    })
    paymentMethod: PaymentMethod | null;

    @Column({ type: 'bigint', default: 0 })
    subtotal: string;

    @Column({ type: 'bigint', default: 0 })
    discount: string;

    @Column({ type: 'bigint', default: 0 })
    tax: string;

    @Column({ type: 'bigint', default: 0 })
    deliveryFee: string;

    @Column({ type: 'bigint', default: 0 })
    total: string;

    @Column({ type: 'int', nullable: true })
    confirmedVersion: number | null;

    @Column({ type: 'timestamptz', nullable: true })
    confirmedAt: Date | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
