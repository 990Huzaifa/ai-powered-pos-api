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
import { Modifier } from './modifier.entity';
import { OrderItem } from './order-item.entity';

@Entity({ name: 'order_item_modifiers' })
@Check(
    'CHK_order_item_modifiers_quantity_price',
    '"quantity" > 0 AND "unitPrice" >= 0',
)
export class OrderItemModifier {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => OrderItem, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'orderItemId' })
    orderItem: OrderItem;

    @ManyToOne(() => Modifier, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'modifierId' })
    modifier: Modifier | null;

    @Column()
    nameSnapshot: string;

    @Column({ type: 'int' })
    quantity: number;

    @Column({ type: 'bigint' })
    unitPrice: string;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
