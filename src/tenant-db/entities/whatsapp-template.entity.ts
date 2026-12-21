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
import { WhatsappTemplateStatus } from '../enums';
import { WhatsappAccount } from './whatsapp-account.entity';

@Entity({ name: 'whatsapp_templates' })
@Unique('UQ_whatsapp_templates_account_name_language', [
    'whatsappAccount',
    'name',
    'language',
])
export class WhatsappTemplate {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => WhatsappAccount, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'whatsappAccountId' })
    whatsappAccount: WhatsappAccount;

    @Column()
    name: string;

    @Column()
    language: string;

    @Column()
    category: string;

    @Column({
        type: 'enum',
        enum: WhatsappTemplateStatus,
        enumName: 'whatsapp_templates_status_enum',
        default: WhatsappTemplateStatus.PENDING,
    })
    status: WhatsappTemplateStatus;

    @Column({ type: 'jsonb', default: {} })
    components: Record<string, unknown>;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
