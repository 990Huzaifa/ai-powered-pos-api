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
import { MessageDirection } from '../enums';
import { SalonConversation } from './salon-conversation.entity';
import { SalonWhatsappAccount } from './salon-whatsapp-account.entity';

@Entity({ name: 'messages' })
@Index('IDX_messages_conversation_created_at', ['conversation', 'createdAt'])
@Index('UQ_messages_account_provider_message', ['whatsappAccount', 'providerMessageId'], {
    unique: true,
    where: '"providerMessageId" IS NOT NULL',
})
export class SalonMessage {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => SalonConversation, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'conversationId' })
    conversation: SalonConversation;

    @ManyToOne(() => SalonWhatsappAccount, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'whatsappAccountId' })
    whatsappAccount: SalonWhatsappAccount;

    @Column({ type: 'varchar', nullable: true })
    providerMessageId: string | null;

    @Column({
        type: 'enum',
        enum: MessageDirection,
        enumName: 'messages_direction_enum',
    })
    direction: MessageDirection;

    @Column()
    type: string;

    @Column({ type: 'text', nullable: true })
    text: string | null;

    @Column({ type: 'varchar', nullable: true })
    mediaId: string | null;

    @Column({ type: 'varchar', nullable: true })
    mediaKey: string | null;

    @Column()
    status: string;

    @Column({ type: 'timestamptz', nullable: true })
    providerTimestamp: Date | null;

    @Column({ type: 'jsonb', default: {} })
    metadata: Record<string, unknown>;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
