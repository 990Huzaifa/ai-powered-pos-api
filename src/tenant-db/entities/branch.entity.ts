import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import { BranchStatus } from '../enums';
import { Restaurant } from './restaurant.entity';

@Entity({ name: 'branches' })
@Unique('UQ_branches_restaurant_code', ['restaurant', 'code'])
@Index('UQ_branches_one_default_per_restaurant', ['restaurant'], {
    unique: true,
    where: `"isDefault" = true`,
})
export class Branch {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @Column()
    name: string;

    @Column({ type: 'varchar', length: 32 })
    code: string;

    @Column({ type: 'text', default: '' })
    address: string;

    @Column({ type: 'varchar', nullable: true })
    contactPhone: string | null;

    @Column({ type: 'varchar', nullable: true })
    bankName: string | null;

    @Column({ type: 'varchar', nullable: true })
    accountTitle: string | null;

    @Column({ type: 'varchar', nullable: true })
    accountNumber: string | null;

    @Column({ type: 'varchar', nullable: true })
    iban: string | null;

    @Column({ type: 'text', nullable: true })
    paymentNote: string | null;

    @Column({
        type: 'enum',
        enum: BranchStatus,
        enumName: 'branches_status_enum',
        default: BranchStatus.ACTIVE,
    })
    status: BranchStatus;

    @Column({ default: false })
    isDefault: boolean;

    @Column({ type: 'jsonb', default: {} })
    settings: Record<string, unknown>;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
