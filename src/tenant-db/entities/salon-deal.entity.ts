import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { SalonDealItem } from './salon-deal-item.entity';
import { Salon } from './salon.entity';

@Entity({ name: 'salon_deals' })
@Index('IDX_salon_deals_salon_active', ['salon', 'active'])
@Check('CHK_salon_deals_price', '"price" >= 0')
export class SalonDeal {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Salon, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'salonId' })
    salon: Salon;

    @Column()
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ type: 'bigint' })
    price: string;

    @Column({ default: 'PKR' })
    currency: string;

    @Column({ default: true })
    active: boolean;

    @Column({ default: true })
    available: boolean;

    @Column({ type: 'int', default: 0 })
    sortOrder: number;

    @OneToMany(() => SalonDealItem, (item) => item.deal)
    items: SalonDealItem[];

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
