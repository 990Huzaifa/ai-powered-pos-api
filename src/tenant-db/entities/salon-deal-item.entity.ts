import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { SalonDeal } from './salon-deal.entity';
import { SalonService } from './salon-service.entity';

@Entity({ name: 'salon_deal_items' })
@Index('IDX_salon_deal_items_dealId', ['deal'])
@Check('CHK_salon_deal_items_quantity', '"quantity" > 0')
export class SalonDealItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => SalonDeal, (deal) => deal.items, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'dealId' })
    deal: SalonDeal;

    @ManyToOne(() => SalonService, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'serviceId' })
    service: SalonService;

    @Column({ type: 'int' })
    quantity: number;

    @Column({ type: 'int', default: 0 })
    sortOrder: number;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
