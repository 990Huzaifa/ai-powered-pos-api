import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import { MenuItem } from './menu-item.entity';

@Entity({ name: 'item_variants' })
@Unique('UQ_item_variants_item_name', ['menuItem', 'name'])
@Check('CHK_item_variants_price', '"price" >= 0')
export class ItemVariant {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => MenuItem, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'menuItemId' })
    menuItem: MenuItem;

    @Column()
    name: string;

    @Column({ type: 'bigint' })
    price: string;

    @Column({ default: true })
    available: boolean;

    @Column({ type: 'int', default: 0 })
    sortOrder: number;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
