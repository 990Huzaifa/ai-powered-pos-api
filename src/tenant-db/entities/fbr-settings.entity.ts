import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    OneToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import { Restaurant } from './restaurant.entity';

export enum FbrEnvironment {
    SANDBOX = 'SANDBOX',
    PRODUCTION = 'PRODUCTION',
}

export enum FbrTaxMode {
    RESTAURANT = 'RESTAURANT',
    ITEM = 'ITEM',
}

@Entity({ name: 'fbr_settings' })
@Unique('UQ_fbr_settings_restaurant', ['restaurant'])
export class FbrSettings {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @OneToOne(() => Restaurant, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'restaurantId' })
    restaurant: Restaurant;

    @Column({ default: false })
    live: boolean;

    @Column({ type: 'varchar', length: 13, nullable: true })
    sellerNtnCnic: string | null;

    @Column({ type: 'varchar', nullable: true })
    sellerBusinessName: string | null;

    @Column({ type: 'varchar', nullable: true })
    sellerProvince: string | null;

    @Column({ type: 'text', nullable: true })
    sellerAddress: string | null;

    @Column({ type: 'varchar', nullable: true })
    strn: string | null;

    @Column({
        type: 'enum',
        enum: FbrEnvironment,
        enumName: 'fbr_environment_enum',
        default: FbrEnvironment.SANDBOX,
    })
    environment: FbrEnvironment;

    @Column({ type: 'text', nullable: true })
    sandboxTokenEnc: string | null;

    @Column({ type: 'text', nullable: true })
    productionTokenEnc: string | null;

    @Column({ type: 'varchar', default: 'Service Provider' })
    businessActivity: string;

    @Column({ type: 'varchar', default: 'Services' })
    sector: string;

    @Column({ type: 'varchar', default: 'SN019' })
    sandboxScenarioId: string;

    @Column({
        type: 'enum',
        enum: FbrTaxMode,
        enumName: 'fbr_tax_mode_enum',
        default: FbrTaxMode.RESTAURANT,
    })
    taxMode: FbrTaxMode;

    @Column({ type: 'varchar', default: '15%' })
    cashRate: string;

    @Column({ type: 'varchar', default: '5%' })
    cardRate: string;

    @Column({ type: 'int', default: 0 })
    furtherTaxBps: number;

    @Column({ default: false })
    pricesIncludeTax: boolean;

    @Column({ type: 'varchar', default: '9801.2000' })
    defaultHsCode: string;

    @Column({ type: 'varchar', default: 'Numbers, pieces, units' })
    defaultUom: string;

    @Column({ type: 'varchar', default: 'Services' })
    defaultSaleType: string;

    @Column({ type: 'varchar', nullable: true })
    defaultSroScheduleNo: string | null;

    @Column({ type: 'varchar', nullable: true })
    defaultSroItemSerialNo: string | null;

    @Column({ type: 'varchar', nullable: true })
    softwareRegNo: string | null;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
