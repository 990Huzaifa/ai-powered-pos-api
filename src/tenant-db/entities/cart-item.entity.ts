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
import { Cart } from './cart.entity';
import { Deal } from './deal.entity';
import { ItemVariant } from './item-variant.entity';
import { MenuItem } from './menu-item.entity';

@Entity({ name: 'cart_items' })
@Check('CHK_cart_items_quantity_price', '"quantity" > 0 AND "unitPrice" >= 0')
@Check(
    'CHK_cart_items_item_or_deal',
    '("menuItemId" IS NOT NULL AND "dealId" IS NULL) OR ("menuItemId" IS NULL AND "dealId" IS NOT NULL)',
)
export class CartItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Cart, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'cartId' })
    cart: Cart;

    @ManyToOne(() => MenuItem, { nullable: true, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'menuItemId' })
    menuItem: MenuItem | null;

    @ManyToOne(() => Deal, { nullable: true, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'dealId' })
    deal: Deal | null;

    @ManyToOne(() => ItemVariant, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'variantId' })
    variant: ItemVariant | null;

    @Column({ type: 'int' })
    quantity: number;

    @Column({ type: 'bigint' })
    unitPrice: string;

    @Column({ type: 'text', nullable: true })
    instructions: string | null;

    @Column({ type: 'jsonb', default: {} })
    itemSnapshot: Record<string, unknown>;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
