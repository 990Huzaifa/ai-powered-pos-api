import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { Salon } from './salon.entity';
import { SalonServiceCategory } from './salon-service-category.entity';

@Entity({ name: 'salon_services' })
export class SalonService {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Salon, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'salonId' })
    salon: Salon;

    @ManyToOne(() => SalonServiceCategory, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'categoryId' })
    category: SalonServiceCategory;

    @Column()
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ type: 'int', default: 30 })
    durationMinutes: number;

    @Column({ type: 'bigint', default: 0 })
    price: string;

    @Column({ default: true })
    active: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
