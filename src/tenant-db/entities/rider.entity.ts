import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { RiderStatus } from '../enums';
import { Branch } from './branch.entity';

@Entity({ name: 'riders' })
@Index('IDX_riders_branch_status', ['branch', 'status'])
export class Rider {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Branch, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'branchId' })
    branch: Branch;

    @Column()
    fullName: string;

    @Column({ type: 'varchar', nullable: true })
    phone: string | null;

    @Column({
        type: 'enum',
        enum: RiderStatus,
        enumName: 'riders_status_enum',
        default: RiderStatus.AVAILABLE,
    })
    status: RiderStatus;

    @Column({ default: true })
    isActive: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
