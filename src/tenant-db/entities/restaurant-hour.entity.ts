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

@Entity({ name: 'restaurant_hours' })
@Check('CHK_restaurant_hours_weekday', '"weekday" >= 0 AND "weekday" <= 6')
export class RestaurantHour {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @Column({ type: 'int' })
    weekday: number;

    @Column({ type: 'time' })
    opensAt: string;

    @Column({ type: 'time' })
    closesAt: string;

    @Column({ default: false })
    isClosed: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
