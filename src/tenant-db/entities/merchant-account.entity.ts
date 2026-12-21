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
import { MerchantAccountStatus } from '../enums';
import { Restaurant } from './restaurant.entity';

@Entity({ name: 'merchant_accounts' })
@Unique('UQ_merchant_accounts_restaurant_provider', ['restaurant', 'provider'])
export class MerchantAccount {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Restaurant, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @Column()
    provider: string;

    @Column()
    merchantRef: string;

    @Column({ type: 'text' })
    credentialsCiphertext: string;

    @Column()
    keyVersion: string;

    @Column({
        type: 'enum',
        enum: MerchantAccountStatus,
        enumName: 'merchant_accounts_status_enum',
        default: MerchantAccountStatus.PENDING,
    })
    status: MerchantAccountStatus;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
