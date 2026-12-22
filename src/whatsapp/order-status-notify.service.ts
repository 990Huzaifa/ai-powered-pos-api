import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Conversation } from '../tenant-db/entities/conversation.entity';
import { Message } from '../tenant-db/entities/message.entity';
import { Order } from '../tenant-db/entities/order.entity';
import { WhatsappAccount } from '../tenant-db/entities/whatsapp-account.entity';
import {
    CustomerSource,
    MessageDirection,
    OrderChannel,
    OrderFulfillmentType,
    OrderStatus,
    WALK_IN_CUSTOMER_WA_ID,
    WhatsappAccountStatus,
} from '../tenant-db/enums';
import { WhatsappOutboundService } from './whatsapp-outbound.service';
import { InboxRealtimeService } from './inbox-realtime.service';
import { WhatsappAiService } from './whatsapp-ai.service';

@Injectable()
export class OrderStatusNotifyService {
    private readonly logger = new Logger(OrderStatusNotifyService.name);

    constructor(
        private readonly outbound: WhatsappOutboundService,
        private readonly realtime: InboxRealtimeService,
        private readonly ai: WhatsappAiService,
    ) {}

    async notifyStatusChange(
        db: DataSource,
        orderId: string,
        status: OrderStatus,
        reason?: string | null,
        tenantId?: string,
    ): Promise<void> {
        try {
            await this.send(db, orderId, status, reason, tenantId);
        } catch (error) {
            this.logger.warn(
                `Order ${orderId} status notify failed: ${
                    error instanceof Error ? error.message : String(error)
                }`,
            );
        }
    }

    private async send(
        db: DataSource,
        orderId: string,
        status: OrderStatus,
        reason?: string | null,
        tenantId?: string,
    ): Promise<void> {
        const order = await db.getRepository(Order).findOne({
            where: { id: orderId },
            relations: ['customer', 'branch', 'restaurant'],
        });
        if (!order?.customer) return;
        if (order.customer.waId === WALK_IN_CUSTOMER_WA_ID) return;
        if (
            order.channel !== OrderChannel.WHATSAPP &&
            order.customer.source !== CustomerSource.WHATSAPP &&
            !order.customer.waId?.includes('@') &&
            !order.customer.phone
        ) {
            return;
        }

        const template = this.buildMessage(order, status, reason);
        if (!template) return;

        const target = await this.resolveTarget(db, order);
        if (!target) {
            this.logger.debug(`No WhatsApp target for order ${order.orderNumber}`);
            return;
        }

        const previousText = target.conversation
            ? (
                  await db.getRepository(Message).findOne({
                      where: {
                          conversation: { id: target.conversation.id },
                          direction: MessageDirection.INBOUND,
                      },
                      order: { createdAt: 'DESC' },
                  })
              )?.text ?? null
            : null;
        const body = await this.ai.composeReply({
            industry: 'restaurant',
            userMessage: previousText || `Order status is now ${status}`,
            previousText,
            operationalReply: template,
        });

        const outboundId = await this.outbound.sendText({
            session: target.session,
            to: target.chatId,
            body,
        });

        if (!outboundId || !target.conversation) return;

        const messages = db.getRepository(Message);
        const existing = await messages.findOne({
            where: { providerMessageId: outboundId },
        });
        if (existing) return;

        await messages.save(
            messages.create({
                conversation: target.conversation,
                whatsappAccount: target.account,
                providerMessageId: outboundId,
                direction: MessageDirection.OUTBOUND,
                type: 'text',
                text: body,
                status: 'sent',
                metadata: {
                    kind: 'order_status',
                    orderId: order.id,
                    orderNumber: order.orderNumber,
                    status,
                },
            }),
        );

        if (tenantId) {
            void this.realtime.notifyByProviderId(tenantId, db, outboundId);
        }
    }

    private async resolveTarget(
        db: DataSource,
        order: Order,
    ): Promise<{
        session: string;
        chatId: string;
        account: WhatsappAccount;
        conversation: Conversation | null;
    } | null> {
        const chatId = this.chatIdForCustomer(order);
        if (!chatId) return null;

        const conversations = db.getRepository(Conversation);
        let conversation =
            (await conversations.findOne({
                where: {
                    customer: { id: order.customer.id },
                    whatsappAccount: { branch: { id: order.branch.id } },
                },
                relations: ['whatsappAccount'],
                order: { updatedAt: 'DESC' },
            })) ??
            (await conversations.findOne({
                where: { customer: { id: order.customer.id } },
                relations: ['whatsappAccount'],
                order: { updatedAt: 'DESC' },
            }));

        let account = conversation?.whatsappAccount ?? null;
        if (!account) {
            account = await db.getRepository(WhatsappAccount).findOne({
                where: [
                    {
                        branch: { id: order.branch.id },
                        status: WhatsappAccountStatus.ACTIVE,
                    },
                    { branch: { id: order.branch.id } },
                ],
                order: { updatedAt: 'DESC' },
            });
        }
        if (!account?.phoneNumberId) return null;

        return {
            session: account.phoneNumberId,
            chatId,
            account,
            conversation,
        };
    }

    private chatIdForCustomer(order: Order): string | null {
        const waId = order.customer.waId?.trim();
        if (waId && waId !== WALK_IN_CUSTOMER_WA_ID) {
            return waId;
        }
        const phone = order.customer.phone?.trim();
        if (phone && !phone.includes('@lid')) {
            return phone;
        }
        return null;
    }

    private buildMessage(
        order: Order,
        status: OrderStatus,
        reason?: string | null,
    ): string | null {
        const num = order.orderNumber;
        const delivery = order.fulfillmentType === OrderFulfillmentType.DELIVERY;
        const note = reason?.trim();

        switch (status) {
            case OrderStatus.PLACED:
                return (
                    `Order #${num} received ✅\n` +
                    `We got your order and will confirm it shortly.`
                );
            case OrderStatus.ACCEPTED:
                return (
                    `Order #${num} accepted ✅\n` +
                    `We've confirmed your order and will start preparing it soon.`
                );
            case OrderStatus.PREPARING:
                return (
                    `Order #${num} is being prepared 👨‍🍳\n` +
                    `Hang tight — your food is on the way to the kitchen.`
                );
            case OrderStatus.READY_FOR_DISPATCH:
                return delivery
                    ? `Order #${num} is ready 📦\nOur rider will pick it up shortly.`
                    : `Order #${num} is ready for pickup ✅\nYou can collect it from the restaurant.`;
            case OrderStatus.OUT_FOR_DELIVERY:
                return (
                    `Order #${num} is on the way 🛵\n` +
                    `Your rider is heading to you now.`
                );
            case OrderStatus.DELIVERED:
                return (
                    `Order #${num} delivered 🎉\n` +
                    `Enjoy your meal! Reply anytime to order again.`
                );
            case OrderStatus.DELIVERY_FAILED:
                return (
                    `Order #${num} delivery failed ❌\n` +
                    (note ? `Reason: ${note}\n` : '') +
                    `Please contact the restaurant for help.`
                );
            case OrderStatus.REJECTED:
                return (
                    `Order #${num} was declined ❌\n` +
                    (note ? `Reason: ${note}\n` : '') +
                    `Sorry about that — reply with a menu item to try again.`
                );
            case OrderStatus.CANCELLED:
                return (
                    `Order #${num} was cancelled ❌\n` +
                    (note ? `Reason: ${note}\n` : '') +
                    `Reply with a menu item anytime to order again.`
                );
            case OrderStatus.EXPIRED:
                return (
                    `Order #${num} expired ⏳\n` +
                    `Reply with a menu item to place a new order.`
                );
            case OrderStatus.PENDING_PAYMENT:
                return (
                    `Order #${num} is awaiting payment 💳\n` +
                    `We'll update you once payment is confirmed.`
                );
        }
    }
}
