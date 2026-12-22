import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import {
    OrderChannel,
    OrderFulfillmentType,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
} from '../enums';
import { Branch } from './branch.entity';
import { Cart } from './cart.entity';
import { Customer } from './customer.entity';
import { DeliveryZone } from './delivery-zone.entity';
import { Restaurant } from './restaurant.entity';

@Entity({ name: 'orders' })
@Unique('UQ_orders_cart', ['cart'])
@Unique('UQ_orders_branch_order_number', ['branch', 'orderNumber'])
@Index('IDX_orders_branch_created_at', ['branch', 'createdAt'])
@Index('IDX_orders_status_created_at', ['status', 'createdAt'])
@Index('IDX_orders_customer_created_at', ['customer', 'createdAt'])
@Index('IDX_orders_fulfillment_status', ['fulfillmentType', 'status'])
@Index('IDX_orders_channel_created_at', ['channel', 'createdAt'])
@Check(
    'CHK_orders_total',
    '"subtotal" >= 0 AND "discount" >= 0 AND "tax" >= 0 AND "deliveryFee" >= 0 AND "total" >= 0 AND "total" = "subtotal" - "discount" + "tax" + "deliveryFee"',
)
export class Order {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @ManyToOne(() => Branch, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'branchId' })
    branch: Branch;

    @ManyToOne(() => Customer, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'customerId' })
    customer: Customer;

    @ManyToOne(() => Cart, { nullable: true, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'cartId' })
    cart: Cart | null;

    @Column({
        type: 'enum',
        enum: OrderChannel,
        enumName: 'orders_channel_enum',
        default: OrderChannel.WHATSAPP,
    })
    channel: OrderChannel;

    @Column({
        type: 'enum',
        enum: OrderFulfillmentType,
        enumName: 'orders_fulfillment_type_enum',
        default: OrderFulfillmentType.PICKUP,
    })
    fulfillmentType: OrderFulfillmentType;

    @Column()
    orderNumber: string;

    @Column({
        type: 'enum',
        enum: OrderStatus,
        enumName: 'orders_status_enum',
    })
    status: OrderStatus;

    @Column({ type: 'int', default: 1 })
    version: number;

    @Column({ default: 'PKR' })
    currency: string;

    @Column({ type: 'bigint' })
    subtotal: string;

    @Column({ type: 'bigint' })
    discount: string;

    @Column({ type: 'bigint' })
    tax: string;

    @Column({ type: 'bigint' })
    deliveryFee: string;

    @Column({ type: 'bigint' })
    total: string;

    @Column({
        type: 'enum',
        enum: PaymentMethod,
        enumName: 'payment_method_enum',
    })
    paymentMethod: PaymentMethod;

    @Column({ type: 'varchar', length: 16, nullable: true })
    tenderType: string | null;

    @Column({
        type: 'enum',
        enum: PaymentStatus,
        enumName: 'payment_status_enum',
    })
    paymentStatus: PaymentStatus;

    @Column({ type: 'jsonb' })
    addressSnapshot: Record<string, unknown>;

    @ManyToOne(() => DeliveryZone, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'deliveryZoneId' })
    deliveryZone: DeliveryZone | null;

    @Column({ type: 'timestamptz' })
    customerConfirmedAt: Date;

    @Column({ type: 'timestamptz', nullable: true })
    estimatedDeliveryAt: Date | null;

    @Column({ type: 'timestamptz', nullable: true })
    acceptedAt: Date | null;

    @Column({ type: 'text', nullable: true })
    cancellationReason: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
