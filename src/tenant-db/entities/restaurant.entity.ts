import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { RestaurantStatus } from '../enums';

@Entity({ name: 'restaurants' })
export class Restaurant {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    name: string;

    @Column({ unique: true })
    slug: string;

    @Column({ type: 'text' })
    address: string;

    @Column({ type: 'varchar', nullable: true })
    contactPhone: string | null;

    @Column({
        type: 'enum',
        enum: RestaurantStatus,
        enumName: 'restaurants_status_enum',
        default: RestaurantStatus.ACTIVE,
    })
    status: RestaurantStatus;

    @Column({ type: 'jsonb', default: {} })
    settings: Record<string, unknown>;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
