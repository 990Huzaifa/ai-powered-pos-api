import {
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

@Entity({ name: 'menu_item_aliases' })
@Unique('UQ_menu_item_aliases_item_normalized', ['menuItem', 'normalizedAlias'])
export class MenuItemAlias {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => MenuItem, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'menuItemId' })
    menuItem: MenuItem;

    @Column()
    alias: string;

    @Column()
    normalizedAlias: string;

    @Column({ type: 'varchar', nullable: true })
    language: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
