import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { Salon } from './salon.entity';
import { SalonAppointmentItem } from './salon-appointment-item.entity';
import { SalonBranch } from './salon-branch.entity';
import { SalonCustomer } from './salon-customer.entity';
import { User } from './user.entity';

export enum SalonAppointmentStatus {
    BOOKED = 'BOOKED',
    CONFIRMED = 'CONFIRMED',
    IN_PROGRESS = 'IN_PROGRESS',
    COMPLETED = 'COMPLETED',
    CANCELLED = 'CANCELLED',
    NO_SHOW = 'NO_SHOW',
}

@Entity({ name: 'salon_appointments' })
export class SalonAppointment {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Salon, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'salonId' })
    salon: Salon;

    @ManyToOne(() => SalonBranch, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'branchId' })
    branch: SalonBranch;

    @ManyToOne(() => SalonCustomer, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'customerId' })
    customer: SalonCustomer;

    @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'staffUserId' })
    staffUser: User | null;

    @Column()
    appointmentNumber: string;

    @Column({
        type: 'enum',
        enum: SalonAppointmentStatus,
        enumName: 'salon_appointments_status_enum',
        default: SalonAppointmentStatus.BOOKED,
    })
    status: SalonAppointmentStatus;

    @Column({ type: 'timestamptz' })
    startsAt: Date;

    @Column({ type: 'timestamptz' })
    endsAt: Date;

    @Column({ type: 'bigint', default: 0 })
    total: string;

    @Column({ type: 'text', nullable: true })
    notes: string | null;

    @OneToMany(() => SalonAppointmentItem, (item) => item.appointment)
    items: SalonAppointmentItem[];

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
