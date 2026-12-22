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
import { ConversationState } from '../enums';
import { SalonCustomer } from './salon-customer.entity';
import { SalonWhatsappAccount } from './salon-whatsapp-account.entity';
import { User } from './user.entity';

@Entity({ name: 'conversations' })
@Unique('UQ_conversations_account_customer', ['whatsappAccount', 'customer'])
export class SalonConversation {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => SalonWhatsappAccount, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'whatsappAccountId' })
    whatsappAccount: SalonWhatsappAccount;

    @ManyToOne(() => SalonCustomer, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'customerId' })
    customer: SalonCustomer;

    @Column({
        type: 'enum',
        enum: ConversationState,
        enumName: 'conversations_state_enum',
        default: ConversationState.IDLE,
    })
    state: ConversationState;

    @Column({ type: 'int', default: 1 })
    version: number;

    @Column({ type: 'timestamptz', nullable: true })
    lastInboundAt: Date | null;

    @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
    @JoinColumn({ name: 'humanOwnerId' })
    humanOwner: User | null;

    @Column({ default: false })
    botPaused: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
