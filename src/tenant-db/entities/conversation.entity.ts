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
import { Customer } from './customer.entity';
import { User } from './user.entity';
import { WhatsappAccount } from './whatsapp-account.entity';

@Entity({ name: 'conversations' })
@Unique('UQ_conversations_account_customer', ['whatsappAccount', 'customer'])
export class Conversation {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => WhatsappAccount, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'whatsappAccountId' })
    whatsappAccount: WhatsappAccount;

    @ManyToOne(() => Customer, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'customerId' })
    customer: Customer;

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
