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
import { MenuCategory } from './menu-category.entity';
import { Restaurant } from './restaurant.entity';

@Entity({ name: 'menu_items' })
@Index('IDX_menu_items_restaurant_available', ['restaurant', 'available'])
@Index('UQ_menu_items_restaurant_sku', ['restaurant', 'sku'], {
    unique: true,
    where: '"sku" IS NOT NULL',
})
@Check('CHK_menu_items_base_price', '"basePrice" >= 0')
export class MenuItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @ManyToOne(() => MenuCategory, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'categoryId' })
    category: MenuCategory;

    @Column({ type: 'varchar', nullable: true })
    sku: string | null;

    @Column({ type: 'varchar', nullable: true })
    hsCode: string | null;

    @Column({ type: 'varchar', nullable: true })
    uom: string | null;

    @Column({ type: 'varchar', nullable: true })
    saleType: string | null;

    @Column({ type: 'varchar', nullable: true })
    taxRate: string | null;

    @Column({ type: 'varchar', nullable: true })
    sroScheduleNo: string | null;

    @Column({ type: 'varchar', nullable: true })
    sroItemSerialNo: string | null;

    @Column()
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ type: 'bigint' })
    basePrice: string;

    @Column({ default: 'PKR' })
    currency: string;

    @Column({ type: 'varchar', nullable: true })
    imageKey: string | null;

    @Column({ default: true })
    active: boolean;

    @Column({ default: true })
    available: boolean;

    @Column({ type: 'int', default: 1 })
    version: number;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
