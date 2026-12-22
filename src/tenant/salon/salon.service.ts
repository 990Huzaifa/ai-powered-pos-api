import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { S3Service } from 'src/common/s3/s3.service';
import { WhatsappOutboundService } from 'src/whatsapp/whatsapp-outbound.service';
import { WhatsappAiService } from 'src/whatsapp/whatsapp-ai.service';
import { SalonAppointmentCounter } from 'src/tenant-db/entities/salon-appointment-counter.entity';
import {
    SalonAppointment,
    SalonAppointmentStatus,
} from 'src/tenant-db/entities/salon-appointment.entity';
import { SalonAppointmentItem } from 'src/tenant-db/entities/salon-appointment-item.entity';
import { SalonBranch } from 'src/tenant-db/entities/salon-branch.entity';
import { SalonConversation } from 'src/tenant-db/entities/salon-conversation.entity';
import { SalonCustomer } from 'src/tenant-db/entities/salon-customer.entity';
import { SalonMessage } from 'src/tenant-db/entities/salon-message.entity';
import { SalonWhatsappAccount } from 'src/tenant-db/entities/salon-whatsapp-account.entity';
import { SalonDeal } from 'src/tenant-db/entities/salon-deal.entity';
import { SalonDealItem } from 'src/tenant-db/entities/salon-deal-item.entity';
import {
    SalonPayment,
    SalonPaymentMethod,
    SalonPaymentStatus,
} from 'src/tenant-db/entities/salon-payment.entity';
import { SalonServiceCategory } from 'src/tenant-db/entities/salon-service-category.entity';
import { SalonService } from 'src/tenant-db/entities/salon-service.entity';
import { Salon } from 'src/tenant-db/entities/salon.entity';
import { User } from 'src/tenant-db/entities/user.entity';
import { BranchStatus, ConversationState, MessageDirection, WhatsappAccountStatus } from 'src/tenant-db/enums';
import { BranchAccess, assertBranchAllowed, scopeBranchIds } from '../branches/branch-access';

@Injectable()
export class SalonCatalogService {
    private readonly logger = new Logger(SalonCatalogService.name);

    constructor(
        private readonly s3: S3Service,
        private readonly outbound: WhatsappOutboundService,
        private readonly ai: WhatsappAiService,
    ) {}
    listSalons(db: DataSource) {
        return db.getRepository(Salon).find({ order: { name: 'ASC' } });
    }

    async createSalon(db: DataSource, dto: { name: string; slug?: string; address?: string; contactPhone?: string }) {
        const repo = db.getRepository(Salon);
        const slug = (dto.slug || dto.name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const salon = await repo.save(
            repo.create({
                name: dto.name.trim(),
                slug,
                address: dto.address ?? '',
                contactPhone: dto.contactPhone ?? null,
                isActive: true,
            }),
        );
        const branchRepo = db.getRepository(SalonBranch);
        await branchRepo.save(
            branchRepo.create({
                salon,
                name: salon.name,
                code: 'MAIN',
                address: salon.address,
                isDefault: true,
            }),
        );
        const customerRepo = db.getRepository(SalonCustomer);
        await customerRepo.save(
            customerRepo.create({
                salon,
                displayName: 'Walk-in',
                phone: 'walkin',
                isWalkIn: true,
            }),
        );
        return salon;
    }

    async listBranches(db: DataSource, access: BranchAccess, salonId?: string) {
        const where: Record<string, unknown> = {};
        if (salonId) where.salon = { id: salonId };
        if (access.branchIds) where.id = In(access.branchIds);
        return db.getRepository(SalonBranch).find({
            where,
            relations: ['salon'],
            order: { name: 'ASC' },
        });
    }

    async createBranch(
        db: DataSource,
        dto: {
            salonId: string;
            name: string;
            code: string;
            address?: string;
            contactPhone?: string;
            bankName?: string | null;
            accountTitle?: string | null;
            accountNumber?: string | null;
            iban?: string | null;
            paymentNote?: string | null;
        },
    ) {
        const salon = await db.getRepository(Salon).findOne({ where: { id: dto.salonId } });
        if (!salon) throw new NotFoundException('Salon not found');
        const repo = db.getRepository(SalonBranch);
        return repo.save(
            repo.create({
                salon,
                name: dto.name.trim(),
                code: dto.code.trim().toUpperCase(),
                address: dto.address ?? '',
                contactPhone: dto.contactPhone ?? null,
                bankName: dto.bankName?.trim() || null,
                accountTitle: dto.accountTitle?.trim() || null,
                accountNumber: dto.accountNumber?.trim() || null,
                iban: dto.iban?.trim() || null,
                paymentNote: dto.paymentNote?.trim() || null,
                status: BranchStatus.ACTIVE,
                isDefault: false,
            }),
        );
    }

    listCategories(db: DataSource, salonId?: string) {
        return db.getRepository(SalonServiceCategory).find({
            where: salonId ? { salon: { id: salonId } } : {},
            relations: ['salon'],
            order: { sortOrder: 'ASC', name: 'ASC' },
        });
    }

    async createCategory(db: DataSource, dto: { salonId: string; name: string }) {
        const salon = await db.getRepository(Salon).findOne({ where: { id: dto.salonId } });
        if (!salon) throw new NotFoundException('Salon not found');
        const repo = db.getRepository(SalonServiceCategory);
        return repo.save(repo.create({ salon, name: dto.name.trim(), active: true }));
    }

    listServices(db: DataSource, salonId?: string) {
        return db.getRepository(SalonService).find({
            where: salonId ? { salon: { id: salonId } } : {},
            relations: ['category', 'salon'],
            order: { name: 'ASC' },
        });
    }

    async createService(
        db: DataSource,
        dto: {
            salonId: string;
            categoryId: string;
            name: string;
            durationMinutes?: number;
            price: string;
            description?: string;
        },
    ) {
        const salon = await db.getRepository(Salon).findOne({ where: { id: dto.salonId } });
        const category = await db.getRepository(SalonServiceCategory).findOne({
            where: { id: dto.categoryId },
        });
        if (!salon || !category) throw new NotFoundException('Salon or category not found');
        const repo = db.getRepository(SalonService);
        return repo.save(
            repo.create({
                salon,
                category,
                name: dto.name.trim(),
                description: dto.description ?? null,
                durationMinutes: dto.durationMinutes ?? 30,
                price: dto.price,
                active: true,
            }),
        );
    }

    async updateService(
        db: DataSource,
        id: string,
        dto: Partial<{ name: string; durationMinutes: number; price: string; active: boolean; description: string }>,
    ) {
        const repo = db.getRepository(SalonService);
        const service = await repo.findOne({ where: { id }, relations: ['category'] });
        if (!service) throw new NotFoundException('Service not found');
        Object.assign(service, dto);
        return repo.save(service);
    }

    async deleteService(db: DataSource, id: string) {
        const repo = db.getRepository(SalonService);
        const service = await repo.findOne({ where: { id } });
        if (!service) throw new NotFoundException('Service not found');
        const usedInAppointments = await db.getRepository(SalonAppointmentItem).count({
            where: { service: { id } },
        });
        const usedInDeals = await db.getRepository(SalonDealItem).count({
            where: { service: { id } },
        });
        if (usedInAppointments || usedInDeals) {
            service.active = false;
            await repo.save(service);
            return { id, deleted: false, deactivated: true };
        }
        await repo.remove(service);
        return { id, deleted: true, deactivated: false };
    }

    async listDeals(db: DataSource, salonId?: string) {
        const deals = await db.getRepository(SalonDeal).find({
            where: salonId ? { salon: { id: salonId } } : {},
            relations: ['salon', 'items', 'items.service'],
            order: { sortOrder: 'ASC', name: 'ASC' },
        });
        return deals.map((deal) => this.presentDeal(deal));
    }

    async createDeal(
        db: DataSource,
        dto: {
            salonId: string;
            name: string;
            price: string;
            description?: string;
            items: { serviceId: string; quantity: number }[];
        },
    ) {
        const salon = await db.getRepository(Salon).findOne({ where: { id: dto.salonId } });
        if (!salon) throw new NotFoundException('Salon not found');
        if (!dto.items?.length) throw new BadRequestException('Add at least one service');

        const savedId = await db.transaction(async (manager) => {
            const deal = await manager.getRepository(SalonDeal).save(
                manager.getRepository(SalonDeal).create({
                    salon,
                    name: dto.name.trim(),
                    description: dto.description?.trim() || null,
                    price: dto.price,
                    active: true,
                    available: true,
                }),
            );
            await this.replaceDealItems(manager.getRepository(SalonDealItem), deal, dto.salonId, dto.items);
            return deal.id;
        });
        return this.getDeal(db, savedId);
    }

    async getDeal(db: DataSource, id: string) {
        const deal = await db.getRepository(SalonDeal).findOne({
            where: { id },
            relations: ['salon', 'items', 'items.service'],
        });
        if (!deal) throw new NotFoundException('Deal not found');
        return this.presentDeal(deal);
    }

    async updateDeal(
        db: DataSource,
        id: string,
        dto: {
            name?: string;
            price?: string;
            description?: string;
            active?: boolean;
            available?: boolean;
            items?: { serviceId: string; quantity: number }[];
        },
    ) {
        const existing = await db.getRepository(SalonDeal).findOne({
            where: { id },
            relations: ['salon'],
        });
        if (!existing) throw new NotFoundException('Deal not found');
        await db.transaction(async (manager) => {
            const deal = await manager.getRepository(SalonDeal).findOne({
                where: { id },
                relations: ['salon'],
            });
            if (!deal) throw new NotFoundException('Deal not found');
            if (dto.name !== undefined) deal.name = dto.name.trim();
            if (dto.price !== undefined) deal.price = dto.price;
            if (dto.description !== undefined) deal.description = dto.description?.trim() || null;
            if (dto.active !== undefined) deal.active = dto.active;
            if (dto.available !== undefined) deal.available = dto.available;
            await manager.getRepository(SalonDeal).save(deal);
            if (dto.items) {
                if (!dto.items.length) throw new BadRequestException('Add at least one service');
                await manager.getRepository(SalonDealItem).delete({ deal: { id } });
                await this.replaceDealItems(
                    manager.getRepository(SalonDealItem),
                    deal,
                    deal.salon.id,
                    dto.items,
                );
            }
        });
        return this.getDeal(db, id);
    }

    async deleteDeal(db: DataSource, id: string) {
        const repo = db.getRepository(SalonDeal);
        const deal = await repo.findOne({ where: { id } });
        if (!deal) throw new NotFoundException('Deal not found');
        const used = await db.getRepository(SalonAppointmentItem).count({
            where: { deal: { id } },
        });
        if (used) {
            deal.active = false;
            deal.available = false;
            await repo.save(deal);
            return { id, deleted: false, deactivated: true };
        }
        await repo.remove(deal);
        return { id, deleted: true, deactivated: false };
    }

    private async replaceDealItems(
        repo: Repository<SalonDealItem>,
        deal: SalonDeal,
        salonId: string,
        items: { serviceId: string; quantity: number }[],
    ) {
        const serviceRepo = repo.manager.getRepository(SalonService);
        const rows: SalonDealItem[] = [];
        for (const [index, item] of items.entries()) {
            const quantity = Math.max(1, Number(item.quantity) || 1);
            const service = await serviceRepo.findOne({
                where: { id: item.serviceId, salon: { id: salonId } },
            });
            if (!service) throw new BadRequestException('Invalid service in deal');
            rows.push(repo.create({ deal, service, quantity, sortOrder: index }));
        }
        await repo.save(rows);
    }

    private presentDeal(deal: SalonDeal) {
        const items = [...(deal.items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
        const listPrice = items.reduce(
            (sum, item) => sum + Number(item.service?.price ?? 0) * item.quantity,
            0,
        );
        const durationMinutes = items.reduce(
            (sum, item) => sum + (item.service?.durationMinutes ?? 0) * item.quantity,
            0,
        );
        return {
            ...deal,
            items,
            listPrice: String(listPrice),
            savings: String(Math.max(0, listPrice - Number(deal.price))),
            durationMinutes,
        };
    }

    listCustomers(db: DataSource, salonId?: string, q?: string) {
        const qb = db
            .getRepository(SalonCustomer)
            .createQueryBuilder('c')
            .leftJoinAndSelect('c.salon', 'salon')
            .orderBy('c.createdAt', 'DESC')
            .take(200);
        if (salonId) qb.andWhere('c.salonId = :salonId', { salonId });
        if (q?.trim()) {
            qb.andWhere('(c.displayName ILIKE :q OR c.phone ILIKE :q)', {
                q: `%${q.trim()}%`,
            });
        }
        return qb.getMany();
    }

    async createCustomer(
        db: DataSource,
        dto: { salonId: string; displayName: string; phone: string; email?: string },
    ) {
        const salon = await db.getRepository(Salon).findOne({ where: { id: dto.salonId } });
        if (!salon) throw new NotFoundException('Salon not found');
        const repo = db.getRepository(SalonCustomer);
        return repo.save(
            repo.create({
                salon,
                displayName: dto.displayName.trim(),
                phone: dto.phone.trim(),
                email: dto.email ?? null,
                isWalkIn: false,
            }),
        );
    }

    async listAppointments(
        db: DataSource,
        access: BranchAccess,
        branch: { id: string } | undefined,
        salonId?: string,
    ) {
        const branchIds = scopeBranchIds(branch, access);
        const qb = db
            .getRepository(SalonAppointment)
            .createQueryBuilder('a')
            .leftJoinAndSelect('a.customer', 'customer')
            .leftJoinAndSelect('a.branch', 'branch')
            .leftJoinAndSelect('a.staffUser', 'staffUser')
            .leftJoinAndSelect('a.items', 'items')
            .leftJoinAndSelect('items.service', 'itemService')
            .leftJoinAndSelect('items.deal', 'itemDeal')
            .orderBy('a.startsAt', 'DESC')
            .take(200);
        if (salonId) qb.andWhere('a.salonId = :salonId', { salonId });
        if (branchIds) qb.andWhere('a.branchId IN (:...branchIds)', { branchIds });
        const rows = await qb.getMany();
        if (!rows.length) return rows;
        const payments = await db.getRepository(SalonPayment).find({
            where: { appointment: { id: In(rows.map((row) => row.id)) } },
            relations: ['appointment'],
        });
        const byAppointment = new Map(payments.map((payment) => [payment.appointment.id, payment]));
        return rows.map((row) => ({
            ...row,
            payment: byAppointment.get(row.id) ?? null,
        }));
    }

    async createAppointment(
        db: DataSource,
        access: BranchAccess,
        dto: {
            salonId: string;
            branchId: string;
            customerId?: string;
            staffUserId?: string;
            startsAt?: string;
            serviceIds?: string[];
            items?: { serviceId?: string; dealId?: string; quantity?: number }[];
            notes?: string;
            payNow?: boolean;
            paymentMethod?: SalonPaymentMethod;
        },
    ) {
        assertBranchAllowed(access, dto.branchId);
        const lines = this.normalizeAppointmentLines(dto);
        if (!lines.length) throw new BadRequestException('Select at least one service');

        const created = await db.transaction(async (manager) => {
            const salon = await manager.getRepository(Salon).findOne({ where: { id: dto.salonId } });
            const branch = await manager.getRepository(SalonBranch).findOne({
                where: { id: dto.branchId },
                relations: ['salon'],
            });
            if (!salon || !branch) throw new NotFoundException('Salon or branch not found');

            let customer = dto.customerId
                ? await manager.getRepository(SalonCustomer).findOne({ where: { id: dto.customerId } })
                : await manager.getRepository(SalonCustomer).findOne({
                      where: { salon: { id: salon.id }, isWalkIn: true },
                  });
            if (!customer) throw new NotFoundException('Customer not found');

            const booked = await this.resolveAppointmentLines(manager, salon.id, lines);

            const staffUser = dto.staffUserId
                ? await manager.getRepository(User).findOne({ where: { id: dto.staffUserId } })
                : null;

            const duration = booked.reduce((sum, line) => sum + line.durationMinutes * line.quantity, 0);
            const total = booked.reduce((sum, line) => sum + Number(line.price) * line.quantity, 0);
            const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date();
            const endsAt = new Date(startsAt.getTime() + duration * 60000);

            const counterRepo = manager.getRepository(SalonAppointmentCounter);
            let counter = await counterRepo.findOne({ where: { branch: { id: branch.id } } });
            if (!counter) {
                counter = await counterRepo.save(counterRepo.create({ branch, nextNumber: '1' }));
            }
            const appointmentNumber = String(counter.nextNumber);
            counter.nextNumber = String(Number(counter.nextNumber) + 1);
            await counterRepo.save(counter);

            const appointmentRepo = manager.getRepository(SalonAppointment);
            const appointment = await appointmentRepo.save(
                appointmentRepo.create({
                    salon,
                    branch,
                    customer,
                    staffUser,
                    appointmentNumber,
                    status: dto.payNow
                        ? SalonAppointmentStatus.COMPLETED
                        : SalonAppointmentStatus.BOOKED,
                    startsAt,
                    endsAt,
                    total: String(total),
                    notes: dto.notes ?? null,
                }),
            );

            const itemRepo = manager.getRepository(SalonAppointmentItem);
            await itemRepo.save(
                booked.map((line) =>
                    itemRepo.create({
                        appointment,
                        service: line.service,
                        deal: line.deal,
                        name: line.name,
                        durationMinutes: line.durationMinutes,
                        price: line.price,
                        quantity: line.quantity,
                    }),
                ),
            );

            const method =
                dto.paymentMethod === SalonPaymentMethod.ONLINE
                    ? SalonPaymentMethod.ONLINE
                    : SalonPaymentMethod.CASH;
            const paidNow = Boolean(dto.payNow) && method === SalonPaymentMethod.CASH;
            const paymentRepo = manager.getRepository(SalonPayment);
            const payment = await paymentRepo.save(
                paymentRepo.create({
                    appointment,
                    branch,
                    amount: String(total),
                    method,
                    status: paidNow ? SalonPaymentStatus.PAID : SalonPaymentStatus.UNPAID,
                    paidAt: paidNow ? new Date() : null,
                }),
            );

            const saved = await appointmentRepo.findOne({
                where: { id: appointment.id },
                relations: ['customer', 'branch', 'staffUser', 'items'],
            });
            return { appointment: saved, payment, branch, customer };
        });

        if (
            created.payment.method === SalonPaymentMethod.ONLINE &&
            created.payment.status !== SalonPaymentStatus.PAID &&
            created.appointment
        ) {
            void this.notifyOnlinePayment(db, created.appointment, created.payment, created.branch);
        }
        if (!created.appointment) throw new NotFoundException('Appointment not found');
        return { ...created.appointment, payment: created.payment };
    }

    async updateAppointment(
        db: DataSource,
        id: string,
        dto: {
            status?: SalonAppointmentStatus;
            startsAt?: string;
            notes?: string;
            items?: { serviceId?: string; dealId?: string; quantity?: number }[];
        },
    ) {
        return db.transaction(async (manager) => {
            const repo = manager.getRepository(SalonAppointment);
            const appointment = await repo.findOne({
                where: { id },
                relations: ['salon', 'items'],
            });
            if (!appointment) throw new NotFoundException('Appointment not found');

            const previousDurationMs = appointment.endsAt.getTime() - appointment.startsAt.getTime();
            if (dto.status) appointment.status = dto.status;
            if (dto.notes !== undefined) appointment.notes = dto.notes?.trim() || null;
            if (dto.startsAt) appointment.startsAt = new Date(dto.startsAt);

            if (dto.items) {
                const lines = this.normalizeAppointmentLines({ items: dto.items });
                if (!lines.length) throw new BadRequestException('Select at least one service');
                const booked = await this.resolveAppointmentLines(manager, appointment.salon.id, lines);
                await manager.getRepository(SalonAppointmentItem).delete({ appointment: { id } });
                const itemRepo = manager.getRepository(SalonAppointmentItem);
                appointment.items = await itemRepo.save(
                    booked.map((line) =>
                        itemRepo.create({
                            appointment,
                            service: line.service,
                            deal: line.deal,
                            name: line.name,
                            durationMinutes: line.durationMinutes,
                            price: line.price,
                            quantity: line.quantity,
                        }),
                    ),
                );
                const duration = booked.reduce((sum, line) => sum + line.durationMinutes * line.quantity, 0);
                const total = booked.reduce((sum, line) => sum + Number(line.price) * line.quantity, 0);
                appointment.total = String(total);
                appointment.endsAt = new Date(appointment.startsAt.getTime() + duration * 60000);
                await manager.getRepository(SalonPayment).update(
                    { appointment: { id }, status: SalonPaymentStatus.UNPAID },
                    { amount: String(total) },
                );
            } else if (dto.startsAt) {
                const items = appointment.items ?? [];
                const duration = items.reduce(
                    (sum, item) => sum + item.durationMinutes * (item.quantity || 1),
                    0,
                );
                appointment.endsAt = new Date(
                    appointment.startsAt.getTime() +
                        (duration || Math.max(previousDurationMs / 60000, 30)) * 60000,
                );
            }

            await repo.save(appointment);
            return repo.findOne({
                where: { id },
                relations: ['customer', 'branch', 'staffUser', 'items', 'items.service', 'items.deal'],
            });
        });
    }

    async deleteAppointment(db: DataSource, id: string) {
        const appointment = await db.getRepository(SalonAppointment).findOne({ where: { id } });
        if (!appointment) throw new NotFoundException('Appointment not found');
        await db.transaction(async (manager) => {
            await manager.getRepository(SalonPayment).delete({ appointment: { id } });
            await manager.getRepository(SalonAppointment).delete({ id });
        });
        return { id, deleted: true };
    }

    async listPayments(db: DataSource, access: BranchAccess, branch?: { id: string }) {
        const branchIds = scopeBranchIds(branch, access);
        const rows = await db.getRepository(SalonPayment).find({
            where: branchIds ? { branch: { id: In(branchIds) } } : {},
            relations: ['appointment', 'appointment.customer', 'branch'],
            order: { createdAt: 'DESC' },
            take: 100,
        });
        return Promise.all(rows.map((row) => this.withProof(row)));
    }

    async getPayment(db: DataSource, id: string, access: BranchAccess) {
        const payment = await db.getRepository(SalonPayment).findOne({
            where: { id },
            relations: ['appointment', 'appointment.customer', 'branch'],
        });
        if (!payment) throw new NotFoundException('Payment not found');
        assertBranchAllowed(access, payment.branch?.id);
        return this.withProof(payment);
    }

    async recordPayment(
        db: DataSource,
        id: string,
        dto: { status?: SalonPaymentStatus; method?: SalonPaymentMethod },
        access: BranchAccess,
    ) {
        if (dto.status && dto.status !== SalonPaymentStatus.PAID) {
            throw new BadRequestException('Only PAID payment updates are allowed');
        }
        const payment = await db.getRepository(SalonPayment).findOne({
            where: { id },
            relations: ['appointment', 'appointment.customer', 'branch'],
        });
        if (!payment) throw new NotFoundException('Payment not found');
        assertBranchAllowed(access, payment.branch?.id);
        if (payment.status === SalonPaymentStatus.REFUNDED) {
            throw new BadRequestException('Payment is already refunded');
        }
        if (dto.method === SalonPaymentMethod.CASH || dto.method === SalonPaymentMethod.ONLINE) {
            payment.method = dto.method;
        }
        payment.status = SalonPaymentStatus.PAID;
        payment.paidAt = payment.paidAt ?? new Date();
        await db.getRepository(SalonPayment).save(payment);
        if (payment.appointment) {
            void this.notifyPaymentReceived(db, payment);
        }
        return this.withProof(payment);
    }

    async dashboard(db: DataSource, access: BranchAccess, branch?: { id: string }) {
        const branchIds = scopeBranchIds(branch, access);
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const qb = db.getRepository(SalonAppointment).createQueryBuilder('a');
        if (branchIds) qb.andWhere('a.branchId IN (:...branchIds)', { branchIds });

        const todayQb = qb.clone().andWhere('a.startsAt >= :start', { start });
        const appointmentsToday = await todayQb.getCount();
        const pending = await qb
            .clone()
            .andWhere('a.status IN (:...statuses)', {
                statuses: [
                    SalonAppointmentStatus.BOOKED,
                    SalonAppointmentStatus.CONFIRMED,
                    SalonAppointmentStatus.IN_PROGRESS,
                ],
            })
            .getCount();
        const revenue = await db
            .getRepository(SalonPayment)
            .createQueryBuilder('p')
            .select('COALESCE(SUM(p.amount), 0)', 'sum')
            .where('p.status = :paid', { paid: SalonPaymentStatus.PAID })
            .andWhere('p.createdAt >= :start', { start })
            .andWhere(branchIds ? 'p.branchId IN (:...branchIds)' : '1=1', {
                branchIds: branchIds?.length ? branchIds : [null],
            })
            .getRawOne<{ sum: string }>();

        return {
            ordersToday: appointmentsToday,
            ordersPending: pending,
            revenueToday: String(revenue?.sum ?? '0'),
            customersTotal: await db.getRepository(SalonCustomer).count(),
            menuItemsActive: await db.getRepository(SalonService).count({ where: { active: true } }),
            openConversations: await db.getRepository(SalonConversation).count({
                where: [
                    { state: ConversationState.HUMAN_HANDOVER },
                    { botPaused: true },
                ],
            }),
        };
    }

    private normalizeAppointmentLines(dto: {
        serviceIds?: string[];
        items?: { serviceId?: string; dealId?: string; quantity?: number }[];
    }) {
        if (dto.items?.length) {
            return dto.items.map((item) => ({
                serviceId: item.serviceId,
                dealId: item.dealId,
                quantity: Math.max(1, Number(item.quantity) || 1),
            }));
        }
        return (dto.serviceIds ?? []).map((serviceId) => ({
            serviceId,
            dealId: undefined as string | undefined,
            quantity: 1,
        }));
    }

    private async resolveAppointmentLines(
        manager: EntityManager,
        salonId: string,
        lines: { serviceId?: string; dealId?: string; quantity: number }[],
    ) {
        const booked: {
            service: SalonService | null;
            deal: SalonDeal | null;
            name: string;
            durationMinutes: number;
            price: string;
            quantity: number;
        }[] = [];

        for (const line of lines) {
            if (line.dealId && line.serviceId) {
                throw new BadRequestException('A line is either a service or a deal');
            }
            if (line.dealId) {
                const deal = await manager.getRepository(SalonDeal).findOne({
                    where: { id: line.dealId, salon: { id: salonId }, active: true, available: true },
                    relations: ['items', 'items.service'],
                });
                if (!deal?.items?.length) throw new BadRequestException('Deal is not available');
                const presented = this.presentDeal(deal);
                booked.push({
                    service: null,
                    deal,
                    name: deal.name,
                    durationMinutes: presented.durationMinutes || 30,
                    price: deal.price,
                    quantity: line.quantity,
                });
                continue;
            }
            if (!line.serviceId) throw new BadRequestException('Each line needs a service or a deal');
            const service = await manager.getRepository(SalonService).findOne({
                where: { id: line.serviceId, salon: { id: salonId }, active: true },
            });
            if (!service) throw new BadRequestException('Invalid service');
            booked.push({
                service,
                deal: null,
                name: service.name,
                durationMinutes: service.durationMinutes,
                price: service.price,
                quantity: line.quantity,
            });
        }
        return booked;
    }

    private async withProof(payment: SalonPayment) {
        let proofUrl: string | null = null;
        if (payment.proofKey) {
            try {
                proofUrl = await this.s3.getPresignedGetObjectUrl(payment.proofKey, 60 * 60);
            } catch {
                proofUrl = null;
            }
        }
        return { ...payment, proofUrl };
    }

    formatBankDetails(branch: SalonBranch, amount: string) {
        const lines = ['Bank details:'];
        if (branch.bankName?.trim()) lines.push(`Bank: ${branch.bankName.trim()}`);
        if (branch.accountTitle?.trim()) lines.push(`Account title: ${branch.accountTitle.trim()}`);
        if (branch.accountNumber?.trim()) lines.push(`Account #: ${branch.accountNumber.trim()}`);
        if (branch.iban?.trim()) lines.push(`IBAN: ${branch.iban.trim()}`);
        lines.push(`Amount: PKR ${(Number(amount) / 100).toFixed(2)}`);
        if (branch.paymentNote?.trim()) lines.push(branch.paymentNote.trim());
        return lines.join('\n');
    }

    branchHasBankDetails(branch: SalonBranch | null | undefined) {
        if (!branch) return false;
        return Boolean(branch.accountNumber?.trim() || branch.iban?.trim() || branch.accountTitle?.trim());
    }

    private async notifyOnlinePayment(
        db: DataSource,
        appointment: SalonAppointment,
        payment: SalonPayment,
        branch: SalonBranch,
    ) {
        const customer = appointment.customer;
        if (!customer || customer.isWalkIn || !customer.phone || customer.phone === 'walkin') return;
        const details = this.branchHasBankDetails(branch)
            ? this.formatBankDetails(branch, payment.amount)
            : 'Please pay online and send the payment screenshot here.';
        const template =
            `Appointment #${appointment.appointmentNumber} is booked.\n` +
            `Please pay online, then send the payment screenshot here.\n\n` +
            details;
        const previousText = await this.lastCustomerText(db, customer.id);
        const body = await this.ai.composeReply({
            industry: 'salon',
            userMessage: previousText || 'Appointment booked, online payment needed',
            previousText,
            operationalReply: template,
        });
        await this.sendCustomerMessage(db, branch.id, customer, body, {
            kind: 'salon_payment_request',
            appointmentId: appointment.id,
            paymentId: payment.id,
        });
        const conversation = await db.getRepository(SalonConversation).findOne({
            where: { customer: { id: customer.id } },
            order: { updatedAt: 'DESC' },
        });
        if (conversation) {
            conversation.state = ConversationState.AWAITING_PAYMENT;
            await db.getRepository(SalonConversation).save(conversation);
        }
    }

    private async notifyPaymentReceived(db: DataSource, payment: SalonPayment) {
        const customer = payment.appointment?.customer;
        const branchId = payment.branch?.id;
        if (!customer || !branchId || customer.isWalkIn || !customer.phone || customer.phone === 'walkin') {
            return;
        }
        const previousText = await this.lastCustomerText(db, customer.id);
        const body = await this.ai.composeReply({
            industry: 'salon',
            userMessage: previousText || 'Payment received',
            previousText,
            operationalReply: `Payment received for appointment #${payment.appointment.appointmentNumber}. Thank you.`,
        });
        await this.sendCustomerMessage(
            db,
            branchId,
            customer,
            body,
            {
                kind: 'salon_payment_received',
                appointmentId: payment.appointment.id,
                paymentId: payment.id,
            },
        );
    }

    private async lastCustomerText(db: DataSource, customerId: string): Promise<string | null> {
        const row = await db.getRepository(SalonMessage).findOne({
            where: {
                direction: MessageDirection.INBOUND,
                conversation: { customer: { id: customerId } },
            },
            order: { createdAt: 'DESC' },
        });
        return row?.text?.trim() || null;
    }

    private async sendCustomerMessage(
        db: DataSource,
        branchId: string,
        customer: SalonCustomer,
        body: string,
        metadata: Record<string, unknown>,
    ) {
        try {
            const conversations = db.getRepository(SalonConversation);
            let conversation =
                (await conversations.findOne({
                    where: {
                        customer: { id: customer.id },
                        whatsappAccount: { branch: { id: branchId } },
                    },
                    relations: ['whatsappAccount', 'customer'],
                    order: { updatedAt: 'DESC' },
                })) ??
                (await conversations.findOne({
                    where: { customer: { id: customer.id } },
                    relations: ['whatsappAccount', 'customer'],
                    order: { updatedAt: 'DESC' },
                }));
            let account = conversation?.whatsappAccount ?? null;
            if (!account) {
                account = await db.getRepository(SalonWhatsappAccount).findOne({
                    where: [
                        { branch: { id: branchId }, status: WhatsappAccountStatus.ACTIVE },
                        { branch: { id: branchId } },
                    ],
                    order: { updatedAt: 'DESC' },
                });
            }
            if (!account?.phoneNumberId) return;
            const chatId = customer.phone.trim();
            const outboundId = await this.outbound.sendText({
                session: account.phoneNumberId,
                to: chatId,
                body,
            });
            if (!conversation) {
                conversation = await conversations.save(
                    conversations.create({
                        whatsappAccount: account,
                        customer,
                        state: ConversationState.IDLE,
                        botPaused: false,
                    }),
                );
            }
            if (!outboundId) return;
            const messages = db.getRepository(SalonMessage);
            const existing = await messages.findOne({ where: { providerMessageId: outboundId } });
            if (existing) return;
            await messages.save(
                messages.create({
                    conversation,
                    whatsappAccount: account,
                    providerMessageId: outboundId,
                    direction: MessageDirection.OUTBOUND,
                    type: 'text',
                    text: body,
                    status: 'sent',
                    metadata,
                }),
            );
        } catch (error) {
            this.logger.warn(
                `Salon payment WhatsApp notify failed: ${
                    error instanceof Error ? error.message : String(error)
                }`,
            );
        }
    }
}
