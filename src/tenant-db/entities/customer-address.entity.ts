import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { Customer } from './customer.entity';

@Entity({ name: 'customer_addresses' })
export class CustomerAddress {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Customer, { nullable: false, onDelete: 'CASCADE' })
    @JoinColumn({ name: 'customerId' })
    customer: Customer;

    @Column({ type: 'varchar', nullable: true })
    label: string | null;

    @Column({ type: 'text' })
    address: string;

    @Column({ type: 'varchar', nullable: true })
    landmark: string | null;

    @Column({ type: 'numeric', precision: 9, scale: 6, nullable: true })
    latitude: string | null;

    @Column({ type: 'numeric', precision: 9, scale: 6, nullable: true })
    longitude: string | null;

    @Column({ type: 'timestamptz', nullable: true })
    consentAt: Date | null;

    @Column({ default: true })
    active: boolean;

    @CreateDateColumn({ type: 'timestamptz' })
    createdAt: Date;

    @UpdateDateColumn({ type: 'timestamptz' })
    updatedAt: Date;
}
