import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import { Salon } from './salon.entity';

@Entity({ name: 'salon_customers' })
@Unique('UQ_salon_customers_salon_phone', ['salon', 'phone'])
export class SalonCustomer {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Salon, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'salonId' })
    salon: Salon;

    @Column()
    displayName: string;

    @Column()
    phone: string;

    @Column({ type: 'varchar', nullable: true })
    email: string | null;

    @Column({ default: false })
    isWalkIn: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
