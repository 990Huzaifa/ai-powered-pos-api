import {
    Column,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { SalonAppointment } from './salon-appointment.entity';
import { SalonService } from './salon-service.entity';

@Entity({ name: 'salon_appointment_items' })
export class SalonAppointmentItem {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => SalonAppointment, (appointment) => appointment.items, {
        nullable: false,
        onDelete: 'CASCADE',
    })
    @JoinColumn({ name: 'appointmentId' })
    appointment: SalonAppointment;

    @ManyToOne(() => SalonService, { nullable: false, onDelete: 'RESTRICT' })
    @JoinColumn({ name: 'serviceId' })
    service: SalonService;

    @Column()
    name: string;

    @Column({ type: 'int' })
    durationMinutes: number;

    @Column({ type: 'bigint' })
    price: string;
}
