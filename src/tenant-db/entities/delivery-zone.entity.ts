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
import { Restaurant } from './restaurant.entity';

@Entity({ name: 'delivery_zones' })
@Check(
    'CHK_delivery_zones_amounts',
    '"fee" >= 0 AND "minimumOrder" >= 0 AND "etaMinutes" > 0',
)
export class DeliveryZone {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @Column()
    name: string;

    @Column({ type: 'bigint' })
    fee: string;

    @Column({ type: 'bigint' })
    minimumOrder: string;

    @Column({ type: 'int' })
    etaMinutes: number;

    @Column({ type: 'jsonb', default: {} })
    rules: Record<string, unknown>;

    @Column({ default: true })
    active: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
