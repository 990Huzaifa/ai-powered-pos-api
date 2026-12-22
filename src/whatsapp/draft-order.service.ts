import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { S3Service } from '../common/s3/s3.service';
import { BranchMenuImage } from '../tenant-db/entities/branch-menu-image.entity';
import { Branch } from '../tenant-db/entities/branch.entity';
import { CartItem } from '../tenant-db/entities/cart-item.entity';
import { Cart } from '../tenant-db/entities/cart.entity';
import { Conversation } from '../tenant-db/entities/conversation.entity';
import { Customer } from '../tenant-db/entities/customer.entity';
import { Deal } from '../tenant-db/entities/deal.entity';
import { MenuItemAlias } from '../tenant-db/entities/menu-item-alias.entity';
import { MenuItem } from '../tenant-db/entities/menu-item.entity';
import { Message } from '../tenant-db/entities/message.entity';
import { OrderCounter } from '../tenant-db/entities/order-counter.entity';
import { OrderItem } from '../tenant-db/entities/order-item.entity';
import { OrderStatusHistory } from '../tenant-db/entities/order-status-history.entity';
import { Order } from '../tenant-db/entities/order.entity';
import { OutboxEvent } from '../tenant-db/entities/outbox-event.entity';
import { Payment } from '../tenant-db/entities/payment.entity';
import { WhatsappAccount } from '../tenant-db/entities/whatsapp-account.entity';
import { SalonWhatsappAccount } from '../tenant-db/entities/salon-whatsapp-account.entity';
import { isSalonDb } from '../tenant/salon/salon-db';
import { SalonInboxService } from '../tenant/salon/salon-inbox.service';
import {
    ActorType,
    CartStatus,
    ConversationState,
    MessageDirection,
    OrderChannel,
    OrderFulfillmentType,
    OrderStatus,
    OutboxEventStatus,
    PaymentMethod,
    PaymentStatus,
} from '../tenant-db/enums';
import { findOrCreateWhatsappCustomer } from '../tenant/customers/customer-identity';
import { DeliveryZone } from '../tenant-db/entities/delivery-zone.entity';
import {
    parseCircleRules,
    pointInCircleZone,
} from '../tenant/delivery/delivery-zone-rules';
import {
    cartLineKey,
    cartQuantityMode,
    formatMinorUnits,
    lineTotalMinor,
    matchMenuUtterance,
} from './menu-match';
import { downloadFile } from './waha.client';
import { FbrService } from '../fbr/fbr.service';
import type { ReplyContext } from './whatsapp-ai.service';

export type InboundLocation = {
    latitude: number;
    longitude: number;
    name?: string | null;
    address?: string | null;
};

export type InboundContent = {
    providerMessageId: string;
    /** Raw chat id for replies (may be @lid). */
    from: string;
    /** Stable customer key — prefer digits@c.us. */
    waId?: string;
    /** E.164 phone (+digits) when known. */
    phone?: string | null;
    type: string;
    text: string | null;
    mediaId: string | null;
    mediaMime?: string | null;
    timestamp: string | undefined;
    displayName: string | null;
    location?: InboundLocation | null;
    /** Matcher-friendly rewrite of the customer's original text. */
    flowText?: string | null;
};

type CartMeta = {
    fulfillmentType?: 'PICKUP' | 'DELIVERY';
    paymentMethod?: 'COD' | 'ONLINE';
    latitude?: number;
    longitude?: number;
    locationName?: string | null;
    locationAddress?: string | null;
};

@Injectable()
export class DraftOrderService {
    private readonly logger = new Logger(DraftOrderService.name);

    constructor(
        private readonly s3: S3Service,
        private readonly salonInbox: SalonInboxService,
        private readonly fbr: FbrService,
    ) {}

    private tenantId: string | undefined;

    async recordAndBuildReply(
        dataSource: DataSource,
        account: WhatsappAccount,
        content: InboundContent,
        tenantId?: string,
    ): Promise<{
        replyText: string;
        imageKeys: string[];
        alreadySent: boolean;
        context?: ReplyContext;
    }> {
        if (isSalonDb(dataSource)) {
            const salonAccount = await dataSource.getRepository(SalonWhatsappAccount).findOne({
                where: { id: account.id },
                relations: ['salon', 'branch'],
            });
            if (!salonAccount) {
                return { replyText: 'Salon WhatsApp is not connected.', imageKeys: [], alreadySent: false };
            }
            return this.salonInbox.recordAndBuildReply(dataSource, salonAccount, content);
        }
        const restaurantId = account.restaurant.id;
        this.tenantId = tenantId;
        const replyDedupeKey = `whatsapp:reply:${content.providerMessageId}`;

        return dataSource.transaction(async (manager) => {
            const customers = manager.getRepository(Customer);
            const conversations = manager.getRepository(Conversation);
            const messages = manager.getRepository(Message);
            const carts = manager.getRepository(Cart);
            const cartItems = manager.getRepository(CartItem);
            const outbox = manager.getRepository(OutboxEvent);

            const customer = await this.upsertCustomer(customers, account, content);
            const conversation = await this.upsertConversation(
                conversations,
                account,
                customer,
            );

            let message = await messages.findOne({
                where: {
                    providerMessageId: content.providerMessageId,
                    whatsappAccount: { id: account.id },
                },
            });
            if (!message) {
                message = await messages.save(
                    messages.create({
                        conversation,
                        whatsappAccount: account,
                        providerMessageId: content.providerMessageId,
                        direction: MessageDirection.INBOUND,
                        type: content.type,
                        text: content.text,
                        mediaId: content.mediaId,
                        status: 'received',
                        providerTimestamp: this.providerTimestamp(content.timestamp),
                        metadata: content.location
                            ? { location: content.location }
                            : {},
                    }),
                );
            } else if (content.text && !message.text) {
                message.text = content.text;
                await messages.save(message);
            }

            const context: ReplyContext = {
                industry: 'restaurant',
                businessId: restaurantId,
                customerId: customer.id,
                botPaused: conversation.botPaused,
            };

            const existingOutbox = await outbox.findOne({
                where: { dedupeKey: replyDedupeKey },
            });
            if (existingOutbox) {
                const storedBody = existingOutbox.payload?.body;
                const storedKeys = existingOutbox.payload?.imageKeys;
                return {
                    replyText:
                        typeof storedBody === 'string'
                            ? storedBody
                            : 'Thanks, we already got that.',
                    imageKeys: Array.isArray(storedKeys)
                        ? storedKeys.filter((k): k is string => typeof k === 'string')
                        : [],
                    alreadySent: existingOutbox.status === OutboxEventStatus.SENT,
                    context,
                };
            }

            if (conversation.botPaused) {
                const replyText =
                    'A team member will reply here shortly. Thanks for your patience.';
                await this.queueReply(outbox, message.id, replyDedupeKey, content.from, replyText);
                return { replyText, imageKeys: [], alreadySent: false, context };
            }

            const menu = await this.loadMenu(manager, restaurantId);
            const cart = await this.findOpenCart(carts, conversation.id);
            const turn = await this.handleTurn(manager, {
                account,
                conversation,
                customer,
                content: content.flowText
                    ? { ...content, text: content.flowText }
                    : content,
                menu,
                cart,
                carts,
                cartItems,
            });

            conversation.lastInboundAt = new Date();
            conversation.version += 1;
            await conversations.save(conversation);

            await this.queueReply(
                outbox,
                message.id,
                replyDedupeKey,
                content.from,
                turn.replyText,
                turn.imageKeys,
            );
            return {
                replyText: turn.replyText,
                imageKeys: turn.imageKeys,
                alreadySent: false,
                context,
            };
        });
    }

    async updateQueuedReply(
        dataSource: DataSource,
        providerMessageId: string,
        body: string,
    ): Promise<void> {
        if (isSalonDb(dataSource)) {
            return this.salonInbox.updateQueuedReply(dataSource, providerMessageId, body);
        }
        const outbox = dataSource.getRepository(OutboxEvent);
        const event = await outbox.findOne({
            where: { dedupeKey: `whatsapp:reply:${providerMessageId}` },
        });
        if (!event || event.status === OutboxEventStatus.SENT) {
            return;
        }
        event.payload = { ...event.payload, body };
        await outbox.save(event);
    }

    async markReplySent(
        dataSource: DataSource,
        providerMessageId: string,
        outboundProviderId: string | null,
    ): Promise<void> {
        if (isSalonDb(dataSource)) {
            return this.salonInbox.markReplySent(dataSource, providerMessageId, outboundProviderId);
        }
        const outbox = dataSource.getRepository(OutboxEvent);
        const event = await outbox.findOne({
            where: { dedupeKey: `whatsapp:reply:${providerMessageId}` },
        });
        if (!event) {
            return;
        }
        const replyBody = typeof event.payload.body === 'string' ? event.payload.body : null;
        event.status = OutboxEventStatus.SENT;
        event.sentAt = new Date();
        event.attempts += 1;
        event.payload = { ...event.payload, outboundProviderId };
        await outbox.save(event);

        if (!outboundProviderId) {
            return;
        }
        const messages = dataSource.getRepository(Message);
        const inbound = await messages.findOne({
            where: { providerMessageId },
            relations: ['conversation', 'whatsappAccount'],
        });
        if (!inbound) {
            return;
        }
        const existingOutbound = await messages.findOne({
            where: { providerMessageId: outboundProviderId },
        });
        if (existingOutbound) {
            return;
        }
        await messages.save(
            messages.create({
                conversation: inbound.conversation,
                whatsappAccount: inbound.whatsappAccount,
                providerMessageId: outboundProviderId,
                direction: MessageDirection.OUTBOUND,
                type: 'text',
                text: replyBody,
                status: 'sent',
                metadata: {},
            }),
        );
    }

    async markReplyFailed(
        dataSource: DataSource,
        providerMessageId: string,
        reason: string,
    ): Promise<void> {
        if (isSalonDb(dataSource)) {
            return this.salonInbox.markReplyFailed(dataSource, providerMessageId, reason);
        }
        const outbox = dataSource.getRepository(OutboxEvent);
        const event = await outbox.findOne({
            where: { dedupeKey: `whatsapp:reply:${providerMessageId}` },
        });
        if (!event || event.status === OutboxEventStatus.SENT) {
            return;
        }
        event.status = OutboxEventStatus.FAILED;
        event.attempts += 1;
        event.lastError = reason;
        event.nextAttemptAt = new Date(Date.now() + 60_000);
        await outbox.save(event);
    }

    private async handleTurn(
        manager: EntityManager,
        ctx: {
            account: WhatsappAccount;
            conversation: Conversation;
            customer: Customer;
            content: InboundContent;
            menu: Awaited<ReturnType<DraftOrderService['loadMenu']>>;
            cart: Cart | null;
            carts: Repository<Cart>;
            cartItems: Repository<CartItem>;
        },
    ): Promise<{ replyText: string; imageKeys: string[] }> {
        const { conversation, content } = ctx;
        const text = (content.text ?? '').trim();
        const normalized = text.toLowerCase();

        if (this.isCancel(normalized)) {
            return { replyText: await this.cancelOrder(manager, ctx), imageKeys: [] };
        }

        switch (conversation.state) {
            case ConversationState.AWAITING_CLARIFICATION:
                return {
                    replyText: await this.handleFulfillmentChoice(ctx),
                    imageKeys: [],
                };
            case ConversationState.AWAITING_ADDRESS:
                return { replyText: await this.handleLocation(ctx), imageKeys: [] };
            case ConversationState.AWAITING_PAYMENT_METHOD:
                return {
                    replyText: await this.handlePaymentMethod(ctx),
                    imageKeys: [],
                };
            case ConversationState.AWAITING_CONFIRMATION:
                return {
                    replyText: await this.handleConfirmation(manager, ctx),
                    imageKeys: [],
                };
            case ConversationState.AWAITING_PAYMENT:
                return {
                    replyText:
                        (await this.handlePaymentProof(manager, ctx)) ??
                        'Please send the payment screenshot.',
                    imageKeys: [],
                };
            case ConversationState.ORDER_PLACED:
            case ConversationState.TRACKING_ORDER:
                if (content.type === 'image') {
                    const proof = await this.handlePaymentProof(manager, ctx);
                    if (proof) return { replyText: proof, imageKeys: [] };
                }
                if (this.isNewOrder(normalized) || matchMenuUtterance(text, ctx.menu).lines.length) {
                    conversation.state = ConversationState.IDLE;
                    return this.handleIdleOrBuilding(manager, ctx);
                }
                if (this.isMenuRequest(normalized)) {
                    return this.replyWithMenuImages(manager, ctx.account);
                }
                return {
                    replyText:
                        'Your last order is already placed. Reply with a menu item to start a new order.',
                    imageKeys: [],
                };
            case ConversationState.IDLE:
            case ConversationState.BUILDING_CART:
            default:
                return this.handleIdleOrBuilding(manager, ctx);
        }
    }

    private async handleIdleOrBuilding(
        manager: EntityManager,
        ctx: {
            account: WhatsappAccount;
            conversation: Conversation;
            content: InboundContent;
            menu: Awaited<ReturnType<DraftOrderService['loadMenu']>>;
            cart: Cart | null;
            carts: Repository<Cart>;
            cartItems: Repository<CartItem>;
        },
    ): Promise<{ replyText: string; imageKeys: string[] }> {
        const { conversation, content, menu, carts, cartItems, account } = ctx;
        const text = (content.text ?? '').trim();
        const normalized = text.toLowerCase();

        if (content.type === 'location') {
            return {
                replyText:
                    'Please add items first, then choose Delivery to share your live location.',
                imageKeys: [],
            };
        }

        if (this.isMenuRequest(normalized)) {
            return this.replyWithMenuImages(manager, account);
        }

        let cart = ctx.cart;
        if (cart && this.isCheckout(normalized)) {
            const lines = await cartItems.find({ where: { cart: { id: cart.id } } });
            if (!lines.length) {
                return {
                    replyText: 'Your cart is empty. Send a menu item name to start.',
                    imageKeys: [],
                };
            }
            conversation.state = ConversationState.AWAITING_CLARIFICATION;
            return {
                replyText: `${this.formatCartBill(cart, lines, false)}\n\nPickup or Delivery?\nReply *pickup* or *delivery*.`,
                imageKeys: [],
            };
        }

        const matched = matchMenuUtterance(text, menu);
        if (matched.ambiguous.length > 0) {
            conversation.state = ConversationState.BUILDING_CART;
            return {
                replyText:
                    'That name matches more than one dish. Please reply with the exact menu name.',
                imageKeys: [],
            };
        }
        if (matched.lines.length === 0) {
            if (content.type === 'audio' && content.text) {
                return {
                    replyText:
                        'I heard your voice note, but it did not match the menu. Please reply with the item name.',
                    imageKeys: [],
                };
            }
            if (cart) {
                const lines = await cartItems.find({ where: { cart: { id: cart.id } } });
                if (lines.length) {
                    return {
                        replyText: `I could not match that item.\n\n${this.formatCartBill(cart, lines, false)}\n\nSend another item, or reply *done* to checkout.`,
                        imageKeys: [],
                    };
                }
            }
            return {
                replyText:
                    'Please reply with an item or deal name (example: 2 burger, or family deal).\nOr send *menu* to see the menu.',
                imageKeys: [],
            };
        }

        cart = cart ?? (await this.openCart(carts, conversation, account));
        ctx.cart = cart;
        const existingLines = await cartItems.find({
            where: { cart: { id: cart.id } },
            relations: ['menuItem', 'deal'],
        });
        const alreadyRecorded = existingLines.some(
            (line) => line.itemSnapshot?.sourceMessageId === content.providerMessageId,
        );
        if (!alreadyRecorded) {
            const mode = cartQuantityMode(text);
            for (const line of matched.lines) {
                const key = `${line.kind}:${line.id}`;
                const existing = existingLines.find((row) => cartLineKey(row) === key);
                if (existing) {
                    existing.quantity =
                        mode === 'set'
                            ? Math.min(Math.max(line.quantity, 1), 20)
                            : Math.min(existing.quantity + line.quantity, 20);
                    existing.unitPrice = line.unitPrice;
                    existing.itemSnapshot = {
                        ...(existing.itemSnapshot ?? {}),
                        name: line.name,
                        kind: line.kind,
                        menuItemId: line.kind === 'item' ? line.id : null,
                        dealId: line.kind === 'deal' ? line.id : null,
                        detailSnapshot: line.detailSnapshot ?? null,
                        sourceMessageId: content.providerMessageId,
                    };
                    await cartItems.save(existing);
                } else {
                    const created = await cartItems.save(
                        cartItems.create({
                            cart,
                            menuItem:
                                line.kind === 'item'
                                    ? ({ id: line.id } as MenuItem)
                                    : null,
                            deal:
                                line.kind === 'deal' ? ({ id: line.id } as Deal) : null,
                            variant: null,
                            quantity: line.quantity,
                            unitPrice: line.unitPrice,
                            instructions: null,
                            itemSnapshot: {
                                name: line.name,
                                kind: line.kind,
                                menuItemId: line.kind === 'item' ? line.id : null,
                                dealId: line.kind === 'deal' ? line.id : null,
                                detailSnapshot: line.detailSnapshot ?? null,
                                sourceMessageId: content.providerMessageId,
                            },
                        }),
                    );
                    existingLines.push(created);
                }
            }
            await this.recalculate(carts, cartItems, cart);
        }

        conversation.state = ConversationState.BUILDING_CART;
        const lines = await cartItems.find({ where: { cart: { id: cart.id } } });
        return {
            replyText: `${this.formatCartBill(cart, lines, false)}\n\nSend more items, or reply *done* when ready.`,
            imageKeys: [],
        };
    }

    private async replyWithMenuImages(
        manager: EntityManager,
        account: WhatsappAccount,
    ): Promise<{ replyText: string; imageKeys: string[] }> {
        const branchId = account.branch?.id;
        if (!branchId) {
            return {
                replyText:
                    'Menu is not available right now. Please reply with an item name (example: 2 burger).',
                imageKeys: [],
            };
        }
        const rows = await manager.getRepository(BranchMenuImage).find({
            where: { branch: { id: branchId } },
            order: { sortOrder: 'ASC', createdAt: 'ASC' },
            select: ['s3Key'],
        });
        const imageKeys = rows.map((row) => row.s3Key);
        if (!imageKeys.length) {
            return {
                replyText:
                    'Menu images are not uploaded yet. Please reply with an item name (example: 2 burger).',
                imageKeys: [],
            };
        }
        return {
            replyText:
                'Here is our menu. Reply with an item name to order (example: 2 burger). When ready, reply *done*.',
            imageKeys,
        };
    }

    private async handleFulfillmentChoice(ctx: {
        conversation: Conversation;
        content: InboundContent;
        cart: Cart | null;
        carts: Repository<Cart>;
        cartItems: Repository<CartItem>;
    }): Promise<string> {
        const { conversation, content, carts, cartItems } = ctx;
        const cart = ctx.cart;
        if (!cart) {
            conversation.state = ConversationState.IDLE;
            return 'Cart expired. Send a menu item to start again.';
        }
        const lines = await cartItems.find({ where: { cart: { id: cart.id } } });
        if (!lines.length) {
            conversation.state = ConversationState.IDLE;
            return 'Cart is empty. Send a menu item to start again.';
        }

        if (content.type === 'location') {
            return 'First choose *pickup* or *delivery*.';
        }

        const choice = this.parseFulfillment(content.text ?? '');
        if (!choice) {
            return 'Please reply *pickup* or *delivery*.';
        }

        const meta = this.cartMeta(cart);
        meta.fulfillmentType = choice;
        cart.addressSnapshot = meta;

        if (choice === 'PICKUP') {
            cart.deliveryFee = '0';
            await this.recalculate(carts, cartItems, cart);
            conversation.state = ConversationState.AWAITING_PAYMENT_METHOD;
            const freshLines = await cartItems.find({ where: { cart: { id: cart.id } } });
            return `${this.formatCartBill(cart, freshLines, true)}\n\nType: Pickup\n\nPay by *COD* or *online*?\nReply *cod* or *online*.`;
        }

        cart.deliveryFee = '0';
        await this.recalculate(carts, cartItems, cart);
        conversation.state = ConversationState.AWAITING_ADDRESS;
        return 'Please share your *live location* from WhatsApp (📎 → Location → Send current location).';
    }

    private async handleLocation(ctx: {
        account: WhatsappAccount;
        conversation: Conversation;
        content: InboundContent;
        cart: Cart | null;
        carts: Repository<Cart>;
        cartItems: Repository<CartItem>;
    }): Promise<string> {
        const { account, conversation, content, carts, cartItems } = ctx;
        const cart = ctx.cart;
        if (!cart) {
            conversation.state = ConversationState.IDLE;
            return 'Cart expired. Send a menu item to start again.';
        }

        if (content.type !== 'location' || !content.location) {
            return 'Please share your live location from WhatsApp (📎 → Location).';
        }

        const { latitude, longitude } = content.location;
        const zone = await this.findDeliveryZone(
            carts.manager,
            account.restaurant.id,
            latitude,
            longitude,
        );
        if (!zone) {
            conversation.state = ConversationState.AWAITING_ADDRESS;
            return 'Sorry, that location is outside our delivery area. Share a closer location, or reply *pickup*.';
        }

        const meta = this.cartMeta(cart);
        meta.fulfillmentType = 'DELIVERY';
        meta.latitude = latitude;
        meta.longitude = longitude;
        meta.locationName = content.location.name ?? null;
        meta.locationAddress = content.location.address ?? null;
        cart.addressSnapshot = meta;
        cart.deliveryZone = zone;
        cart.deliveryFee = zone.fee;
        await this.recalculate(carts, cartItems, cart);

        conversation.state = ConversationState.AWAITING_PAYMENT_METHOD;
        const lines = await cartItems.find({ where: { cart: { id: cart.id } } });
        return `${this.formatCartBill(cart, lines, true)}\n\nType: Delivery — ${zone.name} (+ PKR ${formatMinorUnits(zone.fee)})\nLocation received.\n\nPay by *COD* or *online*?\nReply *cod* or *online*.`;
    }

    private async handlePaymentMethod(ctx: {
        conversation: Conversation;
        content: InboundContent;
        cart: Cart | null;
        carts: Repository<Cart>;
        cartItems: Repository<CartItem>;
        account: WhatsappAccount;
    }): Promise<string> {
        const { conversation, content, carts, cartItems, account } = ctx;
        const cart = ctx.cart;
        if (!cart) {
            conversation.state = ConversationState.IDLE;
            return 'Cart expired. Send a menu item to start again.';
        }

        const choice = this.parsePaymentMethod(content.text ?? '');
        if (!choice) {
            return 'Please reply *cod* or *online*.';
        }

        if (choice === 'ONLINE' && !this.branchHasBankDetails(account.branch)) {
            return 'Online payment is not set up for this branch. Reply *cod*.';
        }

        const meta = this.cartMeta(cart);
        meta.paymentMethod = choice;
        cart.addressSnapshot = meta;
        cart.paymentMethod = choice === 'ONLINE' ? PaymentMethod.ONLINE : PaymentMethod.COD;
        await carts.save(cart);

        conversation.state = ConversationState.AWAITING_CONFIRMATION;
        const lines = await cartItems.find({ where: { cart: { id: cart.id } } });
        const payLabel = choice === 'ONLINE' ? 'Online' : 'COD';
        return `${this.formatCartBill(cart, lines, true)}\n\nPayment: ${payLabel}\nReply *confirm* to place the order, or *cancel* to stop.`;
    }

    private async findDeliveryZone(
        manager: EntityManager,
        restaurantId: string,
        lat: number,
        lng: number,
    ): Promise<DeliveryZone | null> {
        const zones = await manager.getRepository(DeliveryZone).find({
            where: { restaurant: { id: restaurantId }, active: true },
        });
        const matches = zones
            .map((zone) => ({ zone, circle: parseCircleRules(zone.rules) }))
            .filter(
                (row) =>
                    row.circle &&
                    pointInCircleZone(lat, lng, row.zone.rules),
            )
            .sort(
                (left, right) =>
                    (left.circle?.radiusMeters ?? Number.POSITIVE_INFINITY) -
                    (right.circle?.radiusMeters ?? Number.POSITIVE_INFINITY),
            );
        return matches[0]?.zone ?? null;
    }

    private async handleConfirmation(
        manager: EntityManager,
        ctx: {
            account: WhatsappAccount;
            conversation: Conversation;
            customer: Customer;
            content: InboundContent;
            cart: Cart | null;
            carts: Repository<Cart>;
            cartItems: Repository<CartItem>;
        },
    ): Promise<string> {
        const { conversation, content, carts, cartItems, account, customer } = ctx;
        const cart = ctx.cart;
        if (!cart) {
            conversation.state = ConversationState.IDLE;
            return 'Cart expired. Send a menu item to start again.';
        }

        const normalized = (content.text ?? '').trim().toLowerCase();
        if (!this.isConfirm(normalized)) {
            const lines = await cartItems.find({ where: { cart: { id: cart.id } } });
            return `${this.formatCartBill(cart, lines, true)}\n\nReply *confirm* to place the order, or *cancel* to stop.`;
        }

        if (!account.branch) {
            return 'This WhatsApp number is not linked to a branch yet. Please contact the restaurant.';
        }

        const lines = await cartItems.find({
            where: { cart: { id: cart.id } },
            relations: ['menuItem', 'deal'],
        });
        if (!lines.length) {
            conversation.state = ConversationState.IDLE;
            return 'Cart is empty. Send a menu item to start again.';
        }

        const meta = this.cartMeta(cart);
        const fulfillment =
            meta.fulfillmentType === 'DELIVERY'
                ? OrderFulfillmentType.DELIVERY
                : OrderFulfillmentType.PICKUP;
        const payOnline = meta.paymentMethod === 'ONLINE' || cart.paymentMethod === PaymentMethod.ONLINE;

        if (
            fulfillment === OrderFulfillmentType.DELIVERY &&
            (meta.latitude == null || meta.longitude == null)
        ) {
            conversation.state = ConversationState.AWAITING_ADDRESS;
            return 'Delivery needs your live location. Please share it from WhatsApp.';
        }

        if (payOnline && !this.branchHasBankDetails(account.branch)) {
            conversation.state = ConversationState.AWAITING_PAYMENT_METHOD;
            return 'Online payment is not set up for this branch. Reply *cod*.';
        }

        const order = await this.placeWhatsappOrder(manager, {
            account,
            customer,
            cart,
            lines,
            fulfillment,
            meta,
            paymentMethod: payOnline ? PaymentMethod.ONLINE : PaymentMethod.COD,
        });

        cart.status = CartStatus.CONVERTED;
        await carts.save(cart);

        if (payOnline) {
            conversation.state = ConversationState.AWAITING_PAYMENT;
            return (
                `Order #${order.orderNumber} placed ✅\n` +
                `Total: PKR ${formatMinorUnits(order.total)}\n\n` +
                this.formatBankDetails(account.branch as Branch, order.total) +
                `\n\nPay the amount, then send the payment *screenshot* here.`
            );
        }

        conversation.state = ConversationState.ORDER_PLACED;
        return (
            `Order placed ✅\n` +
            `Order #${order.orderNumber}\n` +
            `Type: ${fulfillment === OrderFulfillmentType.DELIVERY ? 'Delivery' : 'Pickup'}\n` +
            `Total: PKR ${formatMinorUnits(order.total)}\n` +
            `Payment: Cash on ${fulfillment === OrderFulfillmentType.DELIVERY ? 'delivery' : 'pickup'}\n\n` +
            `We will update you here. Reply with a menu item anytime to order again.`
        );
    }

    private async handlePaymentProof(
        manager: EntityManager,
        ctx: {
            account: WhatsappAccount;
            conversation: Conversation;
            customer: Customer;
            content: InboundContent;
        },
    ): Promise<string | null> {
        const { conversation, content, customer, account } = ctx;
        const order = await manager.getRepository(Order).findOne({
            where: {
                customer: { id: customer.id },
                paymentMethod: PaymentMethod.ONLINE,
                status: OrderStatus.PENDING_PAYMENT,
            },
            order: { createdAt: 'DESC' },
        });
        if (!order) {
            if (conversation.state === ConversationState.AWAITING_PAYMENT) {
                conversation.state = ConversationState.ORDER_PLACED;
                return 'No online payment is waiting for a screenshot.';
            }
            return null;
        }

        if (content.type !== 'image' || !content.mediaId) {
            conversation.state = ConversationState.AWAITING_PAYMENT;
            return (
                `Order #${order.orderNumber} is waiting for payment.\n` +
                `Please send the payment *screenshot*.\n\n` +
                this.formatBankDetails(account.branch as Branch, order.total)
            );
        }

        const payments = manager.getRepository(Payment);
        const payment =
            (await payments.findOne({
                where: { order: { id: order.id } },
                order: { createdAt: 'DESC' },
            })) ?? null;
        if (!payment) {
            return 'Payment record missing. Please contact the restaurant.';
        }

        try {
            const { bytes, mimeType } = await downloadFile(content.mediaId);
            const mime = (content.mediaMime || mimeType || 'image/jpeg').split(';')[0].trim();
            const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
            const key = `payment-proofs/${order.id}/${randomUUID()}.${ext}`;
            await this.s3.uploadObject(key, bytes, mime);
            payment.proofKey = key;
            payment.proofMime = mime;
            payment.proofReceivedAt = new Date();
            payment.status = PaymentStatus.PENDING;
            await payments.save(payment);

            order.paymentStatus = PaymentStatus.PENDING;
            await manager.getRepository(Order).save(order);

            const messages = manager.getRepository(Message);
            const inbound = await messages.findOne({
                where: { providerMessageId: content.providerMessageId },
            });
            if (inbound) {
                inbound.type = 'image';
                inbound.mediaKey = key;
                inbound.text = inbound.text || 'Payment screenshot';
                inbound.metadata = { ...(inbound.metadata ?? {}), paymentProof: true, orderId: order.id };
                await messages.save(inbound);
            }
        } catch (error) {
            this.logger.warn(
                `Payment screenshot save failed: ${
                    error instanceof Error ? error.message : String(error)
                }`,
            );
            return 'Could not save that screenshot. Please send the image again.';
        }

        conversation.state = ConversationState.ORDER_PLACED;
        return (
            `Screenshot received for order #${order.orderNumber}.\n` +
            `We'll verify your payment and update you here.`
        );
    }

    private async placeWhatsappOrder(
        manager: EntityManager,
        input: {
            account: WhatsappAccount;
            customer: Customer;
            cart: Cart;
            lines: CartItem[];
            fulfillment: OrderFulfillmentType;
            meta: CartMeta;
            paymentMethod: PaymentMethod;
        },
    ): Promise<Order> {
        const branch = input.account.branch as Branch;
        const restaurant = input.account.restaurant;
        const orderNumber = await this.nextOrderNumber(manager, branch);
        const now = new Date();
        const online = input.paymentMethod === PaymentMethod.ONLINE;

        const orders = manager.getRepository(Order);
        const order = await orders.save(
            orders.create({
                restaurant,
                branch,
                customer: input.customer,
                cart: input.cart,
                channel: OrderChannel.WHATSAPP,
                fulfillmentType: input.fulfillment,
                orderNumber,
                status: online ? OrderStatus.PENDING_PAYMENT : OrderStatus.PLACED,
                version: 1,
                currency: 'PKR',
                subtotal: input.cart.subtotal,
                discount: input.cart.discount || '0',
                tax: input.cart.tax || '0',
                deliveryFee: input.cart.deliveryFee || '0',
                total: input.cart.total,
                paymentMethod: input.paymentMethod,
                tenderType: input.paymentMethod === PaymentMethod.ONLINE ? 'ONLINE' : 'CASH',
                paymentStatus: PaymentStatus.UNPAID,
                deliveryZone: input.cart.deliveryZone ?? null,
                addressSnapshot: {
                    channel: 'WHATSAPP',
                    fulfillmentType: input.fulfillment,
                    latitude: input.meta.latitude ?? null,
                    longitude: input.meta.longitude ?? null,
                    name: input.meta.locationName ?? null,
                    address: input.meta.locationAddress ?? null,
                },
                customerConfirmedAt: now,
                estimatedDeliveryAt: null,
            }),
        );

        const orderItems = manager.getRepository(OrderItem);
        for (const line of input.lines) {
            const snap = line.itemSnapshot ?? {};
            const name =
                (typeof snap.name === 'string' && snap.name) ||
                line.deal?.name ||
                line.menuItem?.name ||
                'Item';
            const detail =
                typeof snap.detailSnapshot === 'string' ? snap.detailSnapshot : null;
            const isDeal =
                !!line.deal ||
                snap.kind === 'deal' ||
                (typeof snap.dealId === 'string' && !!snap.dealId);
            await orderItems.save(
                orderItems.create({
                    order,
                    menuItem: isDeal ? null : (line.menuItem ?? null),
                    variant: null,
                    deal: isDeal
                        ? line.deal ??
                          ({ id: String(snap.dealId) } as Deal)
                        : null,
                    nameSnapshot: name,
                    detailSnapshot: detail,
                    variantSnapshot: null,
                    quantity: line.quantity,
                    unitPrice: line.unitPrice,
                    lineTotal: lineTotalMinor(line.unitPrice, line.quantity).toString(),
                    instructions: line.instructions,
                }),
            );
        }

        const history = manager.getRepository(OrderStatusHistory);
        await history.save(
            history.create({
                order,
                fromStatus: null,
                toStatus: online ? OrderStatus.PENDING_PAYMENT : OrderStatus.PLACED,
                actorType: ActorType.BOT,
                actorId: null,
                reason: 'Customer confirmed on WhatsApp',
            }),
        );

        const payments = manager.getRepository(Payment);
        await payments.save(
            payments.create({
                order,
                method: input.paymentMethod,
                provider: 'whatsapp',
                providerReference: null,
                idempotencyKey: randomUUID(),
                amount: order.total,
                currency: 'PKR',
                status: PaymentStatus.UNPAID,
                paidAt: null,
            }),
        );

        return order;
    }

    private async cancelOrder(
        manager: EntityManager,
        ctx: {
            conversation: Conversation;
            customer: Customer;
            cart: Cart | null;
            carts: Repository<Cart>;
        },
    ): Promise<string> {
        const { conversation, cart, carts, customer } = ctx;
        if (cart && (cart.status === CartStatus.ACTIVE || cart.status === CartStatus.CONFIRMED)) {
            cart.status = CartStatus.EXPIRED;
            await carts.save(cart);
        }

        if (conversation.state === ConversationState.AWAITING_PAYMENT) {
            const orders = manager.getRepository(Order);
            const pending = await orders.findOne({
                where: {
                    customer: { id: customer.id },
                    status: OrderStatus.PENDING_PAYMENT,
                    paymentMethod: PaymentMethod.ONLINE,
                },
                order: { createdAt: 'DESC' },
            });
            if (pending) {
                pending.status = OrderStatus.CANCELLED;
                pending.cancellationReason = 'Customer cancelled before payment';
                await orders.save(pending);
                const history = manager.getRepository(OrderStatusHistory);
                await history.save(
                    history.create({
                        order: pending,
                        fromStatus: OrderStatus.PENDING_PAYMENT,
                        toStatus: OrderStatus.CANCELLED,
                        actorType: ActorType.CUSTOMER,
                        actorId: customer.id,
                        reason: 'Customer cancelled before payment',
                    }),
                );
            }
        }

        conversation.state = ConversationState.IDLE;
        return 'Order cancelled. Send a menu item whenever you want to start again.';
    }

    private formatCartBill(cart: Cart, lines: CartItem[], includeFees: boolean): string {
        const rows = lines
            .map((line) => {
                const name =
                    (typeof line.itemSnapshot?.name === 'string' && line.itemSnapshot.name) ||
                    'Item';
                const lineTotal = lineTotalMinor(line.unitPrice, line.quantity).toString();
                return `${line.quantity} x ${name} — PKR ${formatMinorUnits(lineTotal)}`;
            })
            .join('\n');
        const parts = [`Your order:\n${rows}`, `Subtotal: PKR ${formatMinorUnits(cart.subtotal)}`];
        if (includeFees && BigInt(cart.deliveryFee || '0') > 0n) {
            parts.push(`Delivery: PKR ${formatMinorUnits(cart.deliveryFee)}`);
        }
        parts.push(`Total: PKR ${formatMinorUnits(cart.total)}`);
        return parts.join('\n');
    }

    private cartMeta(cart: Cart): CartMeta {
        const snap = cart.addressSnapshot;
        if (snap && typeof snap === 'object') {
            return { ...(snap as CartMeta) };
        }
        return {};
    }

    private parsePaymentMethod(text: string): 'COD' | 'ONLINE' | null {
        const t = text.trim().toLowerCase();
        if (!t) return null;
        if (/\b(cod|cash|cash on delivery|cash on pickup)\b/.test(t) || t === 'c') {
            return 'COD';
        }
        if (
            /\b(online|bank|transfer|jazzcash|easypaisa|card)\b/.test(t) ||
            t === 'o'
        ) {
            return 'ONLINE';
        }
        return null;
    }

    private branchHasBankDetails(branch: Branch | null | undefined): boolean {
        if (!branch) return false;
        return Boolean(
            branch.accountNumber?.trim() || branch.iban?.trim() || branch.accountTitle?.trim(),
        );
    }

    private formatBankDetails(branch: Branch, total: string): string {
        const lines = ['Bank details:'];
        if (branch.bankName?.trim()) lines.push(`Bank: ${branch.bankName.trim()}`);
        if (branch.accountTitle?.trim()) lines.push(`Account title: ${branch.accountTitle.trim()}`);
        if (branch.accountNumber?.trim()) lines.push(`Account #: ${branch.accountNumber.trim()}`);
        if (branch.iban?.trim()) lines.push(`IBAN: ${branch.iban.trim()}`);
        lines.push(`Amount: PKR ${formatMinorUnits(total)}`);
        if (branch.paymentNote?.trim()) lines.push(branch.paymentNote.trim());
        return lines.join('\n');
    }

    private parseFulfillment(text: string): 'PICKUP' | 'DELIVERY' | null {
        const t = text.trim().toLowerCase();
        if (!t) return null;
        if (/\b(pick\s*up|pickup|takeaway|take\s*away)\b/.test(t) || t === 'p') {
            return 'PICKUP';
        }
        if (/\b(delivery|deliver|home)\b/.test(t) || t === 'd') {
            return 'DELIVERY';
        }
        return null;
    }

    private isCheckout(text: string) {
        return /^(done|bill|checkout|ready|order|complete|ok done)\b/.test(text);
    }

    private isConfirm(text: string) {
        return /^(confirm|yes|y|haan|han|ok|place|place order)\b/.test(text);
    }

    private isCancel(text: string) {
        return /^(cancel|stop|reset|nevermind|never mind)\b/.test(text);
    }

    private isNewOrder(text: string) {
        return /^(new|restart|start)\b/.test(text);
    }

    private isMenuRequest(text: string) {
        return /^(menu|catalogue|catalog|card|list|menucard|menu card)\b/.test(text);
    }

    private async queueReply(
        outbox: Repository<OutboxEvent>,
        messageId: string,
        dedupeKey: string,
        to: string,
        body: string,
        imageKeys: string[] = [],
    ) {
        await outbox.save(
            outbox.create({
                eventType: 'whatsapp.message.send',
                aggregateId: messageId,
                dedupeKey,
                payload: { body, to, imageKeys },
                status: OutboxEventStatus.PENDING,
                attempts: 0,
                nextAttemptAt: new Date(),
            }),
        );
    }

    private async upsertCustomer(
        customers: Repository<Customer>,
        account: WhatsappAccount,
        content: InboundContent,
    ): Promise<Customer> {
        return findOrCreateWhatsappCustomer(
            customers,
            account.restaurant,
            content.waId || content.from,
            content.displayName,
            content.phone,
        );
    }

    private async upsertConversation(
        conversations: Repository<Conversation>,
        account: WhatsappAccount,
        customer: Customer,
    ): Promise<Conversation> {
        const existing = await conversations.findOne({
            where: {
                whatsappAccount: { id: account.id },
                customer: { id: customer.id },
            },
        });
        if (existing) {
            existing.lastInboundAt = new Date();
            return conversations.save(existing);
        }
        return conversations.save(
            conversations.create({
                whatsappAccount: account,
                customer,
                state: ConversationState.IDLE,
                version: 1,
                botPaused: false,
                lastInboundAt: new Date(),
            }),
        );
    }

    private async loadMenu(manager: EntityManager, restaurantId: string) {
        const items = await manager.getRepository(MenuItem).find({
            where: { restaurant: { id: restaurantId }, active: true, available: true },
        });
        const aliases =
            items.length === 0
                ? []
                : await manager.getRepository(MenuItemAlias).find({
                      where: { menuItem: { id: In(items.map((item) => item.id)) } },
                      relations: ['menuItem'],
                  });

        const catalog: Array<{
            kind: 'item' | 'deal';
            id: string;
            name: string;
            basePrice: string;
            aliases: string[];
            detailSnapshot: string | null;
        }> = items.map((item) => ({
            kind: 'item',
            id: item.id,
            name: item.name,
            basePrice: item.basePrice,
            aliases: aliases
                .filter((alias) => alias.menuItem?.id === item.id)
                .map((alias) => alias.normalizedAlias || alias.alias),
            detailSnapshot: null,
        }));

        const deals = await manager.getRepository(Deal).find({
            where: {
                restaurant: { id: restaurantId },
                active: true,
                available: true,
            },
            relations: ['items', 'items.menuItem', 'items.variant'],
        });
        const now = Date.now();
        for (const deal of deals) {
            if (
                (deal.startsAt && deal.startsAt.getTime() > now) ||
                (deal.endsAt && deal.endsAt.getTime() <= now)
            ) {
                continue;
            }
            if (!deal.items?.length) {
                continue;
            }
            const parts = [...deal.items]
                .sort((a, b) => a.sortOrder - b.sortOrder)
                .map((component) => {
                    const label = component.variant
                        ? `${component.menuItem?.name ?? 'Item'} (${component.variant.name})`
                        : (component.menuItem?.name ?? 'Item');
                    return `${component.quantity} ${label}`;
                });
            catalog.push({
                kind: 'deal',
                id: deal.id,
                name: deal.name,
                basePrice: deal.price,
                aliases: [],
                detailSnapshot: parts.join(', '),
            });
        }

        return catalog;
    }

    private async findOpenCart(carts: Repository<Cart>, conversationId: string) {
        return carts.findOne({
            where: {
                conversation: { id: conversationId },
                status: In([CartStatus.ACTIVE, CartStatus.CONFIRMED]),
            },
            relations: ['deliveryZone'],
        });
    }

    private async openCart(
        carts: Repository<Cart>,
        conversation: Conversation,
        account: WhatsappAccount,
    ): Promise<Cart> {
        const existing = await this.findOpenCart(carts, conversation.id);
        if (existing) {
            if (existing.status === CartStatus.CONFIRMED) {
                existing.status = CartStatus.ACTIVE;
                existing.confirmedAt = null;
                existing.confirmedVersion = null;
                existing.version += 1;
                return carts.save(existing);
            }
            return existing;
        }

        return carts.save(
            carts.create({
                conversation,
                restaurant: account.restaurant,
                branch: account.branch ?? null,
                status: CartStatus.ACTIVE,
                version: 1,
                expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
                subtotal: '0',
                discount: '0',
                tax: '0',
                deliveryFee: '0',
                total: '0',
                addressSnapshot: {},
            }),
        );
    }

    private async recalculate(
        carts: Repository<Cart>,
        cartItems: Repository<CartItem>,
        cart: Cart,
    ): Promise<void> {
        const lines = await cartItems.find({ where: { cart: { id: cart.id } } });
        const subtotal = lines.reduce(
            (sum, line) => sum + lineTotalMinor(line.unitPrice, line.quantity),
            0n,
        );
        cart.subtotal = subtotal.toString();
        cart.discount = '0';
        cart.deliveryFee = cart.deliveryFee || '0';
        let restaurantId = cart.restaurant?.id;
        if (!restaurantId) {
            const loaded = await carts.findOne({
                where: { id: cart.id },
                relations: ['restaurant'],
            });
            restaurantId = loaded?.restaurant?.id;
        }
        let tax = 0n;
        if (restaurantId) {
            const quoted = await this.fbr.applyOrderTax(carts.manager.connection, this.tenantId, {
                restaurantId,
                subtotal,
                deliveryFee: BigInt(cart.deliveryFee || '0'),
                paymentMethod: cart.paymentMethod,
                tender: cart.paymentMethod === PaymentMethod.ONLINE ? 'ONLINE' : 'CASH',
            });
            tax = quoted.tax;
            cart.tax = tax.toString();
            cart.total = (quoted.total ?? subtotal + tax + BigInt(cart.deliveryFee)).toString();
        } else {
            cart.tax = '0';
            cart.total = (subtotal + BigInt(cart.deliveryFee)).toString();
        }
        cart.version += 1;
        await carts.save(cart);
    }

    private async nextOrderNumber(manager: EntityManager, branch: Branch) {
        const branchRow = await manager.getRepository(Branch).findOne({
            where: { id: branch.id },
            relations: ['restaurant'],
        });
        if (!branchRow?.restaurant) {
            throw new Error('Branch not found');
        }
        await manager.query(
            `INSERT INTO "order_counters" ("id", "restaurantId", "branchId", "nextNumber", "createdAt", "updatedAt")
             VALUES (gen_random_uuid(), $1, $2, 1, now(), now())
             ON CONFLICT ("branchId") DO NOTHING`,
            [branchRow.restaurant.id, branch.id],
        );
        const counter = await manager.getRepository(OrderCounter).findOne({
            where: { branch: { id: branch.id } },
            lock: { mode: 'pessimistic_write' },
        });
        if (!counter) {
            throw new Error('Could not allocate order number');
        }
        const current = counter.nextNumber;
        counter.nextNumber = (BigInt(current) + 1n).toString();
        await manager.getRepository(OrderCounter).save(counter);
        return `${branchRow.code}-${current.padStart(4, '0')}`;
    }

    private providerTimestamp(timestamp: string | undefined): Date | null {
        if (!timestamp) {
            return null;
        }
        const seconds = Number(timestamp);
        if (!Number.isFinite(seconds)) {
            return null;
        }
        return new Date(seconds * 1000);
    }
}
