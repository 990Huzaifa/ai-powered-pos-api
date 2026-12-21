import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    OneToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { DeliveryStatus } from '../enums';
import { Order } from './order.entity';
import { Rider } from './rider.entity';

@Entity({ name: 'delivery_records' })
export class DeliveryRecord {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @OneToOne(() => Order, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'orderId' })
    order: Order;

    @Column({
        type: 'enum',
        enum: DeliveryStatus,
        enumName: 'delivery_records_status_enum',
        default: DeliveryStatus.PENDING,
    })
    status: DeliveryStatus;

    @ManyToOne(() => Rider, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'riderId' })
    rider: Rider | null;

    @Column({ type: 'varchar', nullable: true })
    riderName: string | null;

    @Column({ type: 'varchar', nullable: true })
    riderPhone: string | null;

    @Column({ type: 'timestamptz', nullable: true })
    dispatchedAt: Date | null;

    @Column({ type: 'timestamptz', nullable: true })
    deliveredAt: Date | null;

    @Column({ type: 'text', nullable: true })
    failureReason: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
