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
import { Deal } from './deal.entity';
import { ItemVariant } from './item-variant.entity';
import { MenuItem } from './menu-item.entity';

@Entity({ name: 'deal_items' })
@Index('IDX_deal_items_dealId', ['deal'])
@Check('CHK_deal_items_quantity', '"quantity" > 0')
export class DealItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Deal, (deal) => deal.items, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'dealId' })
    deal: Deal;

    @ManyToOne(() => MenuItem, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'menuItemId' })
    menuItem: MenuItem;

    @ManyToOne(() => ItemVariant, { nullable: true, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'variantId' })
    variant: ItemVariant | null;

    @Column({ type: 'int' })
    quantity: number;

    @Column({ type: 'int', default: 0 })
    sortOrder: number;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
