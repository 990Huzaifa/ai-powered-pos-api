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
import { CartItem } from './cart-item.entity';
import { Modifier } from './modifier.entity';

@Entity({ name: 'cart_item_modifiers' })
@Check(
    'CHK_cart_item_modifiers_quantity_price',
    '"quantity" > 0 AND "unitPrice" >= 0',
)
export class CartItemModifier {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => CartItem, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'cartItemId' })
    cartItem: CartItem;

    @ManyToOne(() => Modifier, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'modifierId' })
    modifier: Modifier;

    @Column({ type: 'int' })
    quantity: number;

    @Column({ type: 'bigint' })
    unitPrice: string;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
