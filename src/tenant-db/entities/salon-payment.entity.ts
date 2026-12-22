import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { SalonAppointment } from './salon-appointment.entity';
import { SalonBranch } from './salon-branch.entity';

export enum SalonPaymentStatus {
    UNPAID = 'UNPAID',
    PENDING = 'PENDING',
    PAID = 'PAID',
    REFUNDED = 'REFUNDED',
}

export enum SalonPaymentMethod {
    CASH = 'CASH',
    CARD = 'CARD',
    ONLINE = 'ONLINE',
}

@Entity({ name: 'salon_payments' })
export class SalonPayment {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => SalonAppointment, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'appointmentId' })
    appointment: SalonAppointment;

    @ManyToOne(() => SalonBranch, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'branchId' })
    branch: SalonBranch;

    @Column({ type: 'bigint' })
    amount: string;

    @Column({
        type: 'enum',
        enum: SalonPaymentMethod,
        enumName: 'salon_payments_method_enum',
        default: SalonPaymentMethod.CASH,
    })
    method: SalonPaymentMethod;

    @Column({
        type: 'enum',
        enum: SalonPaymentStatus,
        enumName: 'salon_payments_status_enum',
        default: SalonPaymentStatus.UNPAID,
    })
    status: SalonPaymentStatus;

    @Column({ type: 'timestamptz', nullable: true })
    paidAt: Date | null;

    @Column({ type: 'varchar', nullable: true })
    proofKey: string | null;

    @Column({ type: 'varchar', nullable: true })
    proofMime: string | null;

    @Column({ type: 'timestamptz', nullable: true })
    proofReceivedAt: Date | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
