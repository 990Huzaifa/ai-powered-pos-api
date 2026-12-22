import {
    Check,
    Column,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { SalonAppointment } from './salon-appointment.entity';
import { SalonDeal } from './salon-deal.entity';
import { SalonService } from './salon-service.entity';

@Entity({ name: 'salon_appointment_items' })
@Check('CHK_salon_appointment_items_quantity', '"quantity" > 0')
export class SalonAppointmentItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => SalonAppointment, (appointment) => appointment.items, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'appointmentId' })
    appointment: SalonAppointment;

    @ManyToOne(() => SalonService, { nullable: true, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'serviceId' })
    service: SalonService | null;

    @ManyToOne(() => SalonDeal, { nullable: true, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'dealId' })
    deal: SalonDeal | null;

    @Column()
    name: string;

    @Column({ type: 'int' })
    durationMinutes: number;

    @Column({ type: 'bigint' })
    price: string;

    @Column({ type: 'int', default: 1 })
    quantity: number;
}
