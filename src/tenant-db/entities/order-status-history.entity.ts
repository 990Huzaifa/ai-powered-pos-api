import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { ActorType, OrderStatus } from '../enums';
import { Order } from './order.entity';

@Entity({ name: 'order_status_history' })
export class OrderStatusHistory {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Order, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'orderId' })
    order: Order;

    @Column({
        type: 'enum',
        enum: OrderStatus,
        enumName: 'orders_status_enum',
        nullable: true,
    })
    fromStatus: OrderStatus | null;

    @Column({
        type: 'enum',
        enum: OrderStatus,
        enumName: 'orders_status_enum',
    })
    toStatus: OrderStatus;

    @Column({
        type: 'enum',
        enum: ActorType,
        enumName: 'actor_type_enum',
    })
    actorType: ActorType;

    @Column({ type: 'varchar', nullable: true })
    actorId: string | null;

    @Column({ type: 'text', nullable: true })
    reason: string | null;

    @Column({ type: 'uuid', nullable: true })
    eventId: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;
}
