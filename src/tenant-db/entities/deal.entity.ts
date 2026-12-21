import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { DealItem } from './deal-item.entity';
import { Restaurant } from './restaurant.entity';

@Entity({ name: 'deals' })
@Index('IDX_deals_restaurant_active', ['restaurant', 'active'])
@Check('CHK_deals_price', '"price" >= 0')
@Check(
    'CHK_deals_window',
    '"endsAt" IS NULL OR "startsAt" IS NULL OR "endsAt" > "startsAt"',
)
export class Deal {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @Column()
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ type: 'bigint' })
    price: string;

    @Column({ default: 'PKR' })
    currency: string;

    @Column({ type: 'varchar', nullable: true })
    imageKey: string | null;

    @Column({ default: true })
    active: boolean;

    @Column({ default: true })
    available: boolean;

    @Column({ type: 'timestamptz', nullable: true })
    startsAt: Date | null;

    @Column({ type: 'timestamptz', nullable: true })
    endsAt: Date | null;

    @Column({ type: 'int', default: 0 })
    sortOrder: number;

    @OneToMany(() => DealItem, (item) => item.deal)
    items: DealItem[];

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
