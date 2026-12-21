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
import { Branch } from './branch.entity';
import { Restaurant } from './restaurant.entity';

@Entity({ name: 'whatsapp_accounts' })
export class WhatsappAccount {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @ManyToOne(() => Branch, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'branchId' })
    branch: Branch;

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
