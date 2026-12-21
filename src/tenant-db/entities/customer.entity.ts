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
import { CustomerSource } from '../enums';
import { Restaurant } from './restaurant.entity';

@Entity({ name: 'customers' })
@Unique('UQ_customers_restaurant_wa', ['restaurant', 'waId'])
@Index('IDX_customers_restaurant_source', ['restaurant', 'source'])
export class Customer {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @Column()
    waId: string;

    @Column({ type: 'varchar', nullable: true })
    phone: string | null;

    @Column({ type: 'varchar', nullable: true })
    displayName: string | null;

    @Column({
        type: 'enum',
        enum: CustomerSource,
        enumName: 'customers_source_enum',
        default: CustomerSource.POS,
    })
    source: CustomerSource;

    @Column({ type: 'timestamptz', default: () => 'now()' })
    lastSeenAt: Date;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
