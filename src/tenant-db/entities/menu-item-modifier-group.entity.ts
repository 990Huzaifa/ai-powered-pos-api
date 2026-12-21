import {
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import { MenuItem } from './menu-item.entity';
import { ModifierGroup } from './modifier-group.entity';

@Entity({ name: 'menu_item_modifier_groups' })
@Unique('UQ_menu_item_modifier_groups_item_group', ['menuItem', 'group'])
export class MenuItemModifierGroup {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => MenuItem, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'menuItemId' })
    menuItem: MenuItem;

    @ManyToOne(() => ModifierGroup, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'groupId' })
    group: ModifierGroup;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
