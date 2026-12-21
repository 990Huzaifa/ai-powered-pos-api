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
import { ModifierGroup } from './modifier-group.entity';

@Entity({ name: 'modifiers' })
@Check('CHK_modifiers_extra_price', '"extraPrice" >= 0')
export class Modifier {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => ModifierGroup, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'groupId' })
    group: ModifierGroup;

    @Column()
    name: string;

    @Column({ type: 'bigint' })
    extraPrice: string;

    @Column({ default: true })
    available: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
