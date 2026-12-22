import { randomUUID } from 'crypto';
import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, FindOptionsWhere, ILike, In } from 'typeorm';
import { OrderStatusNotifyService } from 'src/whatsapp/order-status-notify.service';
import { S3Service } from 'src/common/s3/s3.service';
import { FbrService } from 'src/fbr/fbr.service';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { Customer } from 'src/tenant-db/entities/customer.entity';
import { Deal } from 'src/tenant-db/entities/deal.entity';
import { DeliveryRecord } from 'src/tenant-db/entities/delivery-record.entity';
import { Rider } from 'src/tenant-db/entities/rider.entity';
import { ItemVariant } from 'src/tenant-db/entities/item-variant.entity';
import { MenuItemModifierGroup } from 'src/tenant-db/entities/menu-item-modifier-group.entity';
import { MenuItem } from 'src/tenant-db/entities/menu-item.entity';
import { Modifier } from 'src/tenant-db/entities/modifier.entity';
import { OrderCounter } from 'src/tenant-db/entities/order-counter.entity';
import { OrderItemModifier } from 'src/tenant-db/entities/order-item-modifier.entity';
import { OrderItem } from 'src/tenant-db/entities/order-item.entity';
import { OrderStatusHistory } from 'src/tenant-db/entities/order-status-history.entity';
import { Order } from 'src/tenant-db/entities/order.entity';
import { Payment } from 'src/tenant-db/entities/payment.entity';
import { Refund } from 'src/tenant-db/entities/refund.entity';
import { FbrInvoice } from 'src/tenant-db/entities/fbr-invoice.entity';
import { Restaurant } from 'src/tenant-db/entities/restaurant.entity';
import {
    ActorType,
    CustomerSource,
    DeliveryStatus,
    BranchStatus,
    OrderChannel,
    OrderFulfillmentType,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
    RiderStatus,
} from 'src/tenant-db/enums';
import {
    assertBranchAllowed,
    BranchAccess,
    BranchScope,
    scopeBranchIds,
} from '../branches/branch-access';
import { ensureWalkInCustomer } from '../customers/customer-identity';
import { escapeLike } from '../menu/menu.service';
import {
    CreatePosOrderDto,
    OrderQueryDto,
    PosOrderLineDto,
    PosPaymentChoice,
    UpdateOrderDeliveryDto,
    UpdateOrderPaymentDto,
    UpdateOrderStatusDto,
} from './dto/orders.dto';
import {
    allowedNextStatuses,
    assertTransitionAllowed,
} from './order-workflow';

const FINAL_STATUSES = [
    OrderStatus.DELIVERED,
    OrderStatus.REJECTED,
    OrderStatus.CANCELLED,
    OrderStatus.EXPIRED,
];

@Injectable()
export class OrdersService {
    constructor(
        private readonly statusNotify: OrderStatusNotifyService,
        private readonly s3: S3Service,
        private readonly fbr: FbrService,
    ) {}

    list(db: DataSource, q: OrderQueryDto, scope: BranchScope) {
        const base: FindOptionsWhere<Order> = {};
        const branchIds = scopeBranchIds(scope.branch, scope.access, q.branchId);
        if (branchIds) base.branch = { id: In(branchIds) };
        if (q.status) base.status = q.status;
        if (q.restaurantId) base.restaurant = { id: q.restaurantId };
        if (q.channel) base.channel = q.channel;
        if (q.fulfillmentType) base.fulfillmentType = q.fulfillmentType;
        if (q.paymentMethod) base.paymentMethod = q.paymentMethod;
        if (q.paymentStatus) base.paymentStatus = q.paymentStatus;

        const term = q.q?.trim();
        const like = ILike(`%${escapeLike(term ?? '')}%`);
        const where: FindOptionsWhere<Order>[] = term
            ? [
                  { ...base, orderNumber: like },
                  { ...base, customer: { displayName: like } },
                  { ...base, customer: { phone: like } },
              ]
            : [base];

        return db.getRepository(Order).find({
            where,
            relations: ['customer', 'restaurant', 'branch'],
            order: { createdAt: 'DESC' },
            take: 100,
        });
    }

    async remove(db: DataSource, id: string, access: BranchAccess) {
        await db.transaction(async (manager) => {
            const order = await manager.getRepository(Order).findOne({
                where: { id },
                relations: ['branch'],
            });
            if (!order) throw new NotFoundException('Order not found');
            assertBranchAllowed(access, order.branch?.id);

            const payments = await manager.getRepository(Payment).find({
                where: { order: { id } },
                select: ['id'],
            });
            const paymentIds = payments.map((p) => p.id);
            if (paymentIds.length) {
                await manager
                    .getRepository(Refund)
                    .createQueryBuilder()
                    .delete()
                    .where('"paymentId" IN (:...paymentIds)', { paymentIds })
                    .execute();
                await manager.getRepository(Payment).delete({ id: In(paymentIds) });
            }

            // items, modifiers, status history, delivery cascade from order
            await manager.getRepository(Order).delete({ id });
        });
        return { deleted: true, id };
    }

    async get(db: DataSource, id: string, access: BranchAccess) {
        const order = await db.getRepository(Order).findOne({
            where: { id },
            relations: ['customer', 'restaurant', 'branch'],
        });
        if (!order) throw new NotFoundException('Order not found');
        assertBranchAllowed(access, order.branch?.id);

        const [items, deliveryRecord, payments, history] = await Promise.all([
            db.getRepository(OrderItem).find({
                where: { order: { id } },
                relations: ['deal'],
                order: { createdAt: 'ASC' },
            }),
            db.getRepository(DeliveryRecord).findOne({
                where: { order: { id } },
                relations: ['rider'],
            }),
            this.paymentsWithProof(
                await db.getRepository(Payment).find({
                    where: { order: { id } },
                    order: { createdAt: 'DESC' },
                }),
            ),
            db.getRepository(OrderStatusHistory).find({
                where: { order: { id } },
                order: { createdAt: 'ASC' },
            }),
        ]);

        return {
            ...order,
            items,
            deliveryRecord,
            payments,
            statusHistory: history,
            allowedNextStatuses: allowedNextStatuses(
                order.fulfillmentType,
                order.status,
            ),
            fbr: db.hasMetadata(FbrInvoice)
                ? await this.fbr.invoiceForOrder(db, id).catch(() => null)
                : null,
        };
    }

    async updateStatus(
        db: DataSource,
        id: string,
        dto: UpdateOrderStatusDto,
        actorId: string,
        access: BranchAccess,
        tenantId?: string,
    ) {
        await db.transaction(async (manager) => {
            const orders = manager.getRepository(Order);
            const order = await orders.findOne({ where: { id }, relations: ['branch'] });
            if (!order) throw new NotFoundException('Order not found');
            assertBranchAllowed(access, order.branch?.id);
            if (order.status === dto.status) {
                throw new BadRequestException('Order already has this status');
            }
            if (FINAL_STATUSES.includes(order.status)) {
                throw new BadRequestException(`Order is already ${order.status}`);
            }
            try {
                assertTransitionAllowed(
                    order.fulfillmentType,
                    order.status,
                    dto.status,
                );
            } catch (error) {
                throw new BadRequestException(
                    error instanceof Error ? error.message : 'Invalid status transition',
                );
            }
            if (
                [OrderStatus.REJECTED, OrderStatus.CANCELLED].includes(dto.status) &&
                !dto.reason?.trim()
            ) {
                throw new BadRequestException('Reason is required');
            }

            const from = order.status;
            order.status = dto.status;
            order.version += 1;
            if (dto.status === OrderStatus.ACCEPTED && !order.acceptedAt) {
                order.acceptedAt = new Date();
            }
            if ([OrderStatus.REJECTED, OrderStatus.CANCELLED].includes(dto.status)) {
                order.cancellationReason = dto.reason!.trim();
            }
            await orders.save(order);

            if (
                order.fulfillmentType === OrderFulfillmentType.DELIVERY &&
                dto.status === OrderStatus.OUT_FOR_DELIVERY
            ) {
                const deliveryRepo = manager.getRepository(DeliveryRecord);
                const record =
                    (await deliveryRepo.findOne({ where: { order: { id } } })) ??
                    deliveryRepo.create({ order });
                record.status = DeliveryStatus.DISPATCHED;
                if (!record.dispatchedAt) record.dispatchedAt = new Date();
                await deliveryRepo.save(record);
            }

            if (
                order.fulfillmentType === OrderFulfillmentType.DELIVERY &&
                dto.status === OrderStatus.DELIVERED
            ) {
                const deliveryRepo = manager.getRepository(DeliveryRecord);
                const record =
                    (await deliveryRepo.findOne({ where: { order: { id } } })) ??
                    deliveryRepo.create({ order });
                record.status = DeliveryStatus.DELIVERED;
                record.deliveredAt = new Date();
                await deliveryRepo.save(record);
            }

            if (
                order.fulfillmentType === OrderFulfillmentType.DELIVERY &&
                dto.status === OrderStatus.DELIVERY_FAILED
            ) {
                const deliveryRepo = manager.getRepository(DeliveryRecord);
                const record =
                    (await deliveryRepo.findOne({ where: { order: { id } } })) ??
                    deliveryRepo.create({ order });
                record.status = DeliveryStatus.FAILED;
                record.failureReason = dto.reason?.trim() || record.failureReason;
                await deliveryRepo.save(record);
            }

            const history = manager.getRepository(OrderStatusHistory);
            await history.save(
                history.create({
                    order,
                    fromStatus: from,
                    toStatus: dto.status,
                    actorType: ActorType.STAFF,
                    actorId,
                    reason: dto.reason?.trim() || null,
                }),
            );
        });

        void this.statusNotify.notifyStatusChange(
            db,
            id,
            dto.status,
            dto.reason?.trim() || null,
            tenantId,
        );

        if ([OrderStatus.REJECTED, OrderStatus.CANCELLED].includes(dto.status)) {
            void this.fbr.maybeSubmitDebitNote(
                db,
                tenantId,
                id,
                dto.reason?.trim() || 'Sale cancelled',
            );
        } else if (dto.status === OrderStatus.DELIVERED) {
            void this.fbr.maybeSubmitSale(db, tenantId, id);
        }

        return this.get(db, id, access);
    }

    async updatePayment(
        db: DataSource,
        id: string,
        dto: UpdateOrderPaymentDto,
        actorId: string,
        access: BranchAccess,
        tenantId?: string,
    ) {
        if (![PaymentStatus.PAID, PaymentStatus.FAILED].includes(dto.status)) {
            throw new BadRequestException('Only PAID or FAILED payment updates are allowed');
        }

        let notifiedStatus: OrderStatus | null = null;
        await db.transaction(async (manager) => {
            const orders = manager.getRepository(Order);
            const order = await orders.findOne({ where: { id }, relations: ['branch'] });
            if (!order) throw new NotFoundException('Order not found');
            assertBranchAllowed(access, order.branch?.id);
            if (FINAL_STATUSES.includes(order.status) && dto.status === PaymentStatus.PAID) {
                throw new BadRequestException(`Order is already ${order.status}`);
            }
            if (
                dto.status === PaymentStatus.PAID &&
                order.paymentMethod === PaymentMethod.ONLINE
            ) {
                const pendingProof = await manager.getRepository(Payment).findOne({
                    where: { order: { id } },
                    order: { createdAt: 'DESC' },
                });
                if (!pendingProof?.proofKey) {
                    throw new BadRequestException('Payment screenshot is required');
                }
            }

            const fromStatus = order.status;
            order.paymentStatus = dto.status;
            order.version += 1;

            if (
                dto.status === PaymentStatus.PAID &&
                order.status === OrderStatus.PENDING_PAYMENT
            ) {
                order.status = OrderStatus.ACCEPTED;
                if (!order.acceptedAt) order.acceptedAt = new Date();
            }
            if (dto.status === PaymentStatus.FAILED && order.status === OrderStatus.PENDING_PAYMENT) {
                order.status = OrderStatus.CANCELLED;
                order.cancellationReason = dto.reason?.trim() || 'Payment failed';
            }
            await orders.save(order);

            const payments = manager.getRepository(Payment);
            const payment =
                (await payments.findOne({
                    where: { order: { id } },
                    order: { createdAt: 'DESC' },
                })) ?? null;
            if (payment) {
                payment.status = dto.status;
                payment.paidAt = dto.status === PaymentStatus.PAID ? new Date() : payment.paidAt;
                await payments.save(payment);
            }

            if (fromStatus !== order.status) {
                notifiedStatus = order.status;
                const history = manager.getRepository(OrderStatusHistory);
                await history.save(
                    history.create({
                        order,
                        fromStatus,
                        toStatus: order.status,
                        actorType: ActorType.STAFF,
                        actorId,
                        reason: dto.reason?.trim() || `Payment marked ${dto.status}`,
                    }),
                );
            }
        });

        if (notifiedStatus) {
            void this.statusNotify.notifyStatusChange(
                db,
                id,
                notifiedStatus,
                dto.reason?.trim() || null,
                tenantId,
            );
        }

        if (dto.status === PaymentStatus.PAID) {
            void this.fbr.maybeSubmitSale(db, tenantId, id);
        }

        return this.get(db, id, access);
    }

    async updateDelivery(
        db: DataSource,
        id: string,
        dto: UpdateOrderDeliveryDto,
        access: BranchAccess,
    ) {
        const order = await db
            .getRepository(Order)
            .findOne({ where: { id }, relations: ['branch'] });
        if (!order) throw new NotFoundException('Order not found');
        assertBranchAllowed(access, order.branch?.id);
        if (order.fulfillmentType !== OrderFulfillmentType.DELIVERY) {
            throw new BadRequestException('Delivery tracking is only for delivery orders');
        }

        const repo = db.getRepository(DeliveryRecord);
        const riders = db.getRepository(Rider);
        const record =
            (await repo.findOne({
                where: { order: { id } },
                relations: ['rider'],
            })) ?? repo.create({ order });

        const previousRiderId = record.rider?.id ?? null;

        if (dto.riderId !== undefined) {
            if (dto.riderId === null) {
                record.rider = null;
            } else {
                const rider = await riders.findOne({
                    where: { id: dto.riderId },
                    relations: ['branch'],
                });
                if (!rider || !rider.isActive) {
                    throw new NotFoundException('Rider not found');
                }
                assertBranchAllowed(access, rider.branch?.id);
                if (order.branch?.id && rider.branch?.id !== order.branch.id) {
                    throw new BadRequestException('Rider belongs to another branch');
                }
                if (
                    rider.status === RiderStatus.ON_ROUTE &&
                    previousRiderId !== rider.id
                ) {
                    throw new BadRequestException('Rider is already on a delivery');
                }
                record.rider = rider;
                record.riderName = rider.fullName;
                record.riderPhone = rider.phone;
            }
        }
        if (dto.riderName !== undefined && dto.riderId === undefined) {
            record.riderName = dto.riderName;
        }
        if (dto.riderPhone !== undefined && dto.riderId === undefined) {
            record.riderPhone = dto.riderPhone;
        }

        record.status = dto.status;
        if (dto.status === DeliveryStatus.DISPATCHED && !record.dispatchedAt) {
            record.dispatchedAt = new Date();
        }
        if (dto.status === DeliveryStatus.DELIVERED) record.deliveredAt = new Date();
        if (dto.status === DeliveryStatus.FAILED) {
            record.failureReason = dto.failureReason ?? record.failureReason ?? null;
        } else if (dto.failureReason !== undefined) {
            record.failureReason = dto.failureReason;
        }

        await repo.save(record);

        const assignedId = record.rider?.id ?? null;
        if (previousRiderId && previousRiderId !== assignedId) {
            await riders.update(
                { id: previousRiderId },
                { status: RiderStatus.AVAILABLE },
            );
        }
        if (assignedId) {
            if (
                dto.status === DeliveryStatus.DISPATCHED ||
                dto.status === DeliveryStatus.PENDING
            ) {
                await riders.update(
                    { id: assignedId },
                    {
                        status:
                            dto.status === DeliveryStatus.DISPATCHED
                                ? RiderStatus.ON_ROUTE
                                : RiderStatus.AVAILABLE,
                    },
                );
            } else if (
                dto.status === DeliveryStatus.DELIVERED ||
                dto.status === DeliveryStatus.FAILED
            ) {
                await riders.update(
                    { id: assignedId },
                    { status: RiderStatus.AVAILABLE },
                );
            }
        }

        return this.get(db, id, access);
    }

    async createPos(
        db: DataSource,
        dto: CreatePosOrderDto,
        actorId: string,
        activeBranch: Branch | undefined,
        access: BranchAccess,
        tenantId?: string,
    ) {
        if (!activeBranch) throw new BadRequestException('Active branch required');
        const orderId = await db.transaction(async (manager) => {
            const branch = await manager.getRepository(Branch).findOne({
                where: { id: activeBranch.id },
                relations: ['restaurant'],
            });
            if (!branch) throw new NotFoundException('Branch not found');
            if (branch.status !== BranchStatus.ACTIVE) {
                throw new BadRequestException('Branch is suspended');
            }
            const restaurant: Restaurant = branch.restaurant;
            if (dto.restaurantId && dto.restaurantId !== restaurant.id) {
                throw new BadRequestException('Branch does not belong to this restaurant');
            }

            const priced = await this.pricePosLines(manager, restaurant.id, dto.items);
            const subtotal = priced.reduce((sum, line) => sum + line.lineTotal, 0n);
            const customer = await this.walkInCustomer(manager, restaurant, dto);
            const orderNumber = await this.nextOrderNumber(manager, branch);
            const offline = dto.paymentMethod === PosPaymentChoice.OFFLINE;
            const tenderType = (dto.tenderType || (offline ? 'CASH' : 'ONLINE')).toUpperCase();
            const taxQuote = await this.fbr.applyOrderTax(db, tenantId, {
                restaurantId: restaurant.id,
                subtotal,
                tender: tenderType,
                paymentMethod: offline ? PaymentMethod.COD : PaymentMethod.ONLINE,
            });
            const tax = taxQuote.tax;
            const total = taxQuote.total ?? subtotal + tax;
            const now = new Date();

            const orders = manager.getRepository(Order);
            const order = await orders.save(
                orders.create({
                    restaurant,
                    branch,
                    customer,
                    cart: null,
                    channel: OrderChannel.POS,
                    fulfillmentType: OrderFulfillmentType.SERVING,
                    orderNumber,
                    status: offline ? OrderStatus.ACCEPTED : OrderStatus.PENDING_PAYMENT,
                    version: 1,
                    currency: priced[0].currency,
                    subtotal: subtotal.toString(),
                    discount: '0',
                    tax: tax.toString(),
                    deliveryFee: '0',
                    total: total.toString(),
                    paymentMethod: offline ? PaymentMethod.COD : PaymentMethod.ONLINE,
                    paymentStatus: offline ? PaymentStatus.PAID : PaymentStatus.PENDING,
                    tenderType,
                    addressSnapshot: {
                        channel: 'POS',
                        fulfillmentType: OrderFulfillmentType.SERVING,
                        note: dto.note?.trim() || null,
                        address: null,
                        buyerNtnCnic: dto.buyerNtnCnic?.trim() || null,
                    },
                    customerConfirmedAt: now,
                    acceptedAt: offline ? now : null,
                }),
            );

            const items = manager.getRepository(OrderItem);
            const itemModifiers = manager.getRepository(OrderItemModifier);
            for (const line of priced) {
                const orderItem = await items.save(
                    items.create({
                        order,
                        menuItem: line.menuItemId ? ({ id: line.menuItemId } as MenuItem) : null,
                        variant: line.variantId ? ({ id: line.variantId } as ItemVariant) : null,
                        deal: line.dealId ? ({ id: line.dealId } as Deal) : null,
                        nameSnapshot: line.name,
                        variantSnapshot: line.variantName,
                        detailSnapshot: line.detailSnapshot,
                        quantity: line.quantity,
                        unitPrice: line.unitPrice.toString(),
                        lineTotal: line.lineTotal.toString(),
                        instructions: line.instructions,
                    }),
                );
                for (const modifier of line.modifiers) {
                    await itemModifiers.save(
                        itemModifiers.create({
                            orderItem,
                            modifier: { id: modifier.id } as Modifier,
                            nameSnapshot: modifier.name,
                            quantity: 1,
                            unitPrice: modifier.extraPrice.toString(),
                        }),
                    );
                }
            }

            const payments = manager.getRepository(Payment);
            await payments.save(
                payments.create({
                    order,
                    method: offline ? PaymentMethod.COD : PaymentMethod.ONLINE,
                    provider: offline ? 'counter' : null,
                    idempotencyKey: randomUUID(),
                    amount: total.toString(),
                    currency: priced[0].currency,
                    status: offline ? PaymentStatus.PAID : PaymentStatus.PENDING,
                    paidAt: offline ? now : null,
                }),
            );

            const history = manager.getRepository(OrderStatusHistory);
            await history.save(
                history.create({
                    order,
                    fromStatus: null,
                    toStatus: order.status,
                    actorType: ActorType.STAFF,
                    actorId,
                    reason: offline ? 'POS serving cash sale' : 'POS serving online sale',
                }),
            );

            return order.id;
        });

        const created = await this.get(db, orderId, access);
        if (created.paymentStatus === PaymentStatus.PAID) {
            await this.fbr.maybeSubmitSale(db, tenantId, orderId);
            return this.get(db, orderId, access);
        }
        return created;
    }

    private async pricePosLines(
        manager: EntityManager,
        restaurantId: string,
        lines: PosOrderLineDto[],
    ) {
        const priced: Array<{
            menuItemId: string | null;
            dealId: string | null;
            variantId: string | null;
            name: string;
            variantName: string | null;
            detailSnapshot: string | null;
            quantity: number;
            unitPrice: bigint;
            lineTotal: bigint;
            currency: string;
            instructions: string | null;
            modifiers: Array<{ id: string; name: string; extraPrice: bigint }>;
        }> = [];

        for (const line of lines) {
            if (line.dealId && line.menuItemId) {
                throw new BadRequestException('A line is either a menu item or a deal');
            }
            if (line.dealId) {
                priced.push(await this.priceDealLine(manager, restaurantId, line));
                continue;
            }
            if (!line.menuItemId) {
                throw new BadRequestException('Each line needs a menu item or a deal');
            }

            const item = await manager.getRepository(MenuItem).findOne({
                where: {
                    id: line.menuItemId,
                    restaurant: { id: restaurantId },
                    active: true,
                    available: true,
                },
            });
            if (!item) {
                throw new BadRequestException('Menu item is not available at this restaurant');
            }

            let unit = BigInt(item.basePrice);
            let variantName: string | null = null;
            let variantId: string | null = null;
            if (line.variantId) {
                const variant = await manager.getRepository(ItemVariant).findOne({
                    where: { id: line.variantId, menuItem: { id: item.id }, available: true },
                });
                if (!variant) throw new BadRequestException('Variant is not available');
                unit = BigInt(variant.price);
                variantName = variant.name;
                variantId = variant.id;
            }

            const modifiers = await this.selectedModifiers(manager, item.id, line.modifierIds ?? []);
            const extras = modifiers.reduce((sum, modifier) => sum + modifier.extraPrice, 0n);
            const unitPrice = unit + extras;
            priced.push({
                menuItemId: item.id,
                dealId: null,
                variantId,
                name: item.name,
                variantName,
                detailSnapshot: null,
                quantity: line.quantity,
                unitPrice,
                lineTotal: unitPrice * BigInt(line.quantity),
                currency: item.currency,
                instructions: line.instructions?.trim() || null,
                modifiers,
            });
        }

        const currency = priced[0]?.currency;
        if (priced.some((line) => line.currency !== currency)) {
            throw new BadRequestException('All items must use the same currency');
        }
        return priced;
    }

    private async priceDealLine(
        manager: EntityManager,
        restaurantId: string,
        line: PosOrderLineDto,
    ) {
        if (line.variantId || line.modifierIds?.length) {
            throw new BadRequestException('Deal options are set on the deal, not the order line');
        }
        const deal = await manager.getRepository(Deal).findOne({
            where: {
                id: line.dealId,
                restaurant: { id: restaurantId },
                active: true,
                available: true,
            },
            relations: ['items', 'items.menuItem', 'items.variant'],
        });
        if (!deal) throw new BadRequestException('Deal is not available at this restaurant');

        const now = Date.now();
        if (
            (deal.startsAt && deal.startsAt.getTime() > now) ||
            (deal.endsAt && deal.endsAt.getTime() <= now)
        ) {
            throw new BadRequestException('Deal is outside its sale window');
        }
        if (!deal.items?.length) throw new BadRequestException('Deal has no items');

        const parts: string[] = [];
        for (const component of [...deal.items].sort((a, b) => a.sortOrder - b.sortOrder)) {
            if (!component.menuItem?.active || !component.menuItem.available) {
                throw new BadRequestException(`Deal item ${component.menuItem?.name ?? ''} is not available`);
            }
            if (component.variant && !component.variant.available) {
                throw new BadRequestException(`Deal variant ${component.variant.name} is not available`);
            }
            const label = component.variant
                ? `${component.menuItem.name} (${component.variant.name})`
                : component.menuItem.name;
            parts.push(`${component.quantity} ${label}`);
        }

        const unitPrice = BigInt(deal.price);
        return {
            menuItemId: null,
            dealId: deal.id,
            variantId: null,
            name: deal.name,
            variantName: null,
            detailSnapshot: parts.join(', '),
            quantity: line.quantity,
            unitPrice,
            lineTotal: unitPrice * BigInt(line.quantity),
            currency: deal.currency,
            instructions: line.instructions?.trim() || null,
            modifiers: [] as Array<{ id: string; name: string; extraPrice: bigint }>,
        };
    }

    private async selectedModifiers(
        manager: EntityManager,
        menuItemId: string,
        modifierIds: string[],
    ) {
        const uniqueIds = [...new Set(modifierIds)];
        if (uniqueIds.length !== modifierIds.length) {
            throw new BadRequestException('Duplicate modifier on one line');
        }

        const links = await manager.getRepository(MenuItemModifierGroup).find({
            where: { menuItem: { id: menuItemId } },
            relations: ['group'],
        });
        const activeLinks = links.filter((link) => link.group?.active);
        const allowed = new Set(activeLinks.map((link) => link.group.id));

        const selected = uniqueIds.length
            ? await manager.getRepository(Modifier).find({
                  where: { id: In(uniqueIds) },
                  relations: ['group'],
              })
            : [];
        if (selected.length !== uniqueIds.length) {
            throw new BadRequestException('Modifier is not available');
        }

        const counts = new Map<string, number>();
        for (const modifier of selected) {
            if (!modifier.available || !modifier.group || !allowed.has(modifier.group.id)) {
                throw new BadRequestException(`Modifier ${modifier.name} is not allowed on this item`);
            }
            counts.set(modifier.group.id, (counts.get(modifier.group.id) ?? 0) + 1);
        }

        for (const link of activeLinks) {
            const count = counts.get(link.group.id) ?? 0;
            if (count < link.group.minSelect || count > link.group.maxSelect) {
                throw new BadRequestException(
                    `${link.group.name} needs between ${link.group.minSelect} and ${link.group.maxSelect} choices`,
                );
            }
        }

        return selected.map((modifier) => ({
            id: modifier.id,
            name: modifier.name,
            extraPrice: BigInt(modifier.extraPrice),
        }));
    }

    private async walkInCustomer(
        manager: EntityManager,
        restaurant: Restaurant,
        dto: CreatePosOrderDto,
    ) {
        const phone = dto.customerPhone?.trim() || null;
        const name = dto.customerName?.trim() || null;
        const customers = manager.getRepository(Customer);

        if (!phone && !name) {
            return ensureWalkInCustomer(manager, restaurant);
        }

        if (phone) {
            const existing = await customers.findOne({
                where: { restaurant: { id: restaurant.id }, phone },
            });
            if (existing) {
                if (name) existing.displayName = name;
                existing.lastSeenAt = new Date();
                return customers.save(existing);
            }
        }

        return customers.save(
            customers.create({
                restaurant,
                waId: `pos:${randomUUID()}`,
                phone,
                displayName: name || 'Walk-in',
                source: CustomerSource.POS,
                lastSeenAt: new Date(),
            }),
        );
    }

    private async paymentsWithProof(payments: Payment[]) {
        return Promise.all(
            payments.map(async (payment) => ({
                ...payment,
                proofUrl: payment.proofKey
                    ? await this.s3.getPresignedGetObjectUrl(payment.proofKey, 60 * 60)
                    : null,
            })),
        );
    }

    /** Per-branch sequence, formatted `<BRANCH_CODE>-0001`. */
    private async nextOrderNumber(manager: EntityManager, branch: Branch) {
        await manager.query(
            `INSERT INTO "order_counters" ("id", "restaurantId", "branchId", "nextNumber", "createdAt", "updatedAt")
             VALUES (gen_random_uuid(), $1, $2, 1, now(), now())
             ON CONFLICT ("branchId") DO NOTHING`,
            [branch.restaurant.id, branch.id],
        );
        const counter = await manager.getRepository(OrderCounter).findOne({
            where: { branch: { id: branch.id } },
            lock: { mode: 'pessimistic_write' },
        });
        if (!counter) throw new BadRequestException('Could not allocate an order number');
        const current = counter.nextNumber;
        counter.nextNumber = (BigInt(current) + 1n).toString();
        await manager.getRepository(OrderCounter).save(counter);
        return `${branch.code}-${current.padStart(4, '0')}`;
    }
}