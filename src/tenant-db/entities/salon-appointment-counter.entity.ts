import {
    Column,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
} from 'typeorm';
import { SalonBranch } from './salon-branch.entity';

@Entity({ name: 'salon_appointment_counters' })
@Unique('UQ_salon_appointment_counters_branch', ['branch'])
export class SalonAppointmentCounter {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => SalonBranch, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'branchId' })
    branch: SalonBranch;

    @Column({ type: 'bigint', default: 1 })
    nextNumber: string;
}
