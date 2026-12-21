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
import { Deal } from './deal.entity';
import { ItemVariant } from './item-variant.entity';
import { MenuItem } from './menu-item.entity';
import { Order } from './order.entity';

@Entity({ name: 'order_items' })
@Check(
    'CHK_order_items_quantity_price',
    '"quantity" > 0 AND "unitPrice" >= 0 AND "lineTotal" >= 0',
)
export class OrderItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Order, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'orderId' })
    order: Order;

    @ManyToOne(() => MenuItem, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'menuItemId' })
    menuItem: MenuItem | null;

    @ManyToOne(() => ItemVariant, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'variantId' })
    variant: ItemVariant | null;

    @ManyToOne(() => Deal, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'dealId' })
    deal: Deal | null;

    @Column()
    nameSnapshot: string;

    @Column({ type: 'text', nullable: true })
    detailSnapshot: string | null;

    @Column({ type: 'varchar', nullable: true })
    variantSnapshot: string | null;

    @Column({ type: 'int' })
    quantity: number;

    @Column({ type: 'bigint' })
    unitPrice: string;

    @Column({ type: 'bigint' })
    lineTotal: string;

    @Column({ type: 'text', nullable: true })
    instructions: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
