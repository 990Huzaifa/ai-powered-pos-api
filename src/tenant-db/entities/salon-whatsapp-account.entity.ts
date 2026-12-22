import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { WhatsappAccountStatus } from '../enums';
import { SalonBranch } from './salon-branch.entity';
import { Salon } from './salon.entity';

@Entity({ name: 'whatsapp_accounts' })
export class SalonWhatsappAccount {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Salon, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'salonId' })
    salon: Salon;

    @ManyToOne(() => SalonBranch, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'branchId' })
    branch: SalonBranch;

    @Column()
    wabaId: string;

    @Column({ unique: true })
    phoneNumberId: string;

    @Column()
    displayPhone: string;

    @Column({ type: 'text' })
    accessTokenCiphertext: string;

    @Column()
    keyVersion: string;

    @Column({ type: 'timestamptz', nullable: true })
    tokenExpiresAt: Date | null;

    @Column({
        type: 'enum',
        enum: WhatsappAccountStatus,
        enumName: 'whatsapp_accounts_status_enum',
        default: WhatsappAccountStatus.PENDING,
    })
    status: WhatsappAccountStatus;

    @Column({ type: 'timestamptz', nullable: true })
    lastHealthAt: Date | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
