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

@Entity({ name: 'salon_service_categories' })
export class SalonServiceCategory {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Salon, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'salonId' })
    salon: Salon;

    @Column()
    name: string;

    @Column({ type: 'int', default: 0 })
    sortOrder: number;

    @Column({ default: true })
    active: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
