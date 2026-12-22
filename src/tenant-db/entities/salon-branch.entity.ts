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
import { BranchStatus } from '../enums';
import { Salon } from './salon.entity';

@Entity({ name: 'salon_branches' })
@Unique('UQ_salon_branches_salon_code', ['salon', 'code'])
export class SalonBranch {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Salon, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'salonId' })
    salon: Salon;

    @Column()
    name: string;

    @Column({ type: 'varchar', length: 32 })
    code: string;

    @Column({ type: 'text', default: '' })
    address: string;

    @Column({ type: 'varchar', nullable: true })
    contactPhone: string | null;

    @Column({ type: 'varchar', nullable: true })
    bankName: string | null;

    @Column({ type: 'varchar', nullable: true })
    accountTitle: string | null;

    @Column({ type: 'varchar', nullable: true })
    accountNumber: string | null;

    @Column({ type: 'varchar', nullable: true })
    iban: string | null;

    @Column({ type: 'text', nullable: true })
    paymentNote: string | null;

    @Column({
        type: 'enum',
        enum: BranchStatus,
        enumName: 'salon_branches_status_enum',
        default: BranchStatus.ACTIVE,
    })
    status: BranchStatus;

    @Column({ default: false })
    isDefault: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
