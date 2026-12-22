import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { OutboxEvent } from 'src/tenant-db/entities/outbox-event.entity';
import { SalonConversation } from 'src/tenant-db/entities/salon-conversation.entity';
import { SalonCustomer } from 'src/tenant-db/entities/salon-customer.entity';
import { SalonDeal } from 'src/tenant-db/entities/salon-deal.entity';
import { SalonMessage } from 'src/tenant-db/entities/salon-message.entity';
import { SalonService } from 'src/tenant-db/entities/salon-service.entity';
import { SalonWhatsappAccount } from 'src/tenant-db/entities/salon-whatsapp-account.entity';
import {
    ConversationState,
    MessageDirection,
    OutboxEventStatus,
} from 'src/tenant-db/enums';
import type { InboundContent } from 'src/whatsapp/draft-order.service';

@Injectable()
export class SalonInboxService {
    async recordAndBuildReply(
        dataSource: DataSource,
        account: SalonWhatsappAccount,
        content: InboundContent,
    ): Promise<{ replyText: string; imageKeys: string[]; alreadySent: boolean }> {
        const replyDedupeKey = `whatsapp:reply:${content.providerMessageId}`;

        return dataSource.transaction(async (manager) => {
            const customers = manager.getRepository(SalonCustomer);
            const conversations = manager.getRepository(SalonConversation);
            const messages = manager.getRepository(SalonMessage);
            const outbox = manager.getRepository(OutboxEvent);

            const customer = await this.upsertCustomer(customers, account, content);
            const conversation = await this.upsertConversation(conversations, account, customer);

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
                        metadata: content.location ? { location: content.location } : {},
                    }),
                );
            } else if (content.text && !message.text) {
                message.text = content.text;
                await messages.save(message);
            }

            const existingOutbox = await outbox.findOne({ where: { dedupeKey: replyDedupeKey } });
            if (existingOutbox) {
                const storedBody = existingOutbox.payload?.body;
                return {
                    replyText:
                        typeof storedBody === 'string' ? storedBody : 'Thanks, we already got that.',
                    imageKeys: [],
                    alreadySent: existingOutbox.status === OutboxEventStatus.SENT,
                };
            }

            const replyText = conversation.botPaused
                ? 'A team member will reply here shortly. Thanks for your patience.'
                : await this.catalogReply(manager, account.salon.id);

            conversation.lastInboundAt = new Date();
            conversation.version += 1;
            await conversations.save(conversation);

            await outbox.save(
                outbox.create({
                    eventType: 'whatsapp.message.send',
                    aggregateId: message.id,
                    dedupeKey: replyDedupeKey,
                    payload: { body: replyText, to: content.from, imageKeys: [] },
                    status: OutboxEventStatus.PENDING,
                    attempts: 0,
                    nextAttemptAt: new Date(),
                }),
            );

            return { replyText, imageKeys: [], alreadySent: false };
        });
    }

    async markReplySent(
        dataSource: DataSource,
        providerMessageId: string,
        outboundProviderId: string | null,
    ): Promise<void> {
        const outbox = dataSource.getRepository(OutboxEvent);
        const event = await outbox.findOne({
            where: { dedupeKey: `whatsapp:reply:${providerMessageId}` },
        });
        if (!event) return;
        const replyBody = typeof event.payload.body === 'string' ? event.payload.body : null;
        event.status = OutboxEventStatus.SENT;
        event.sentAt = new Date();
        event.attempts += 1;
        event.payload = { ...event.payload, outboundProviderId };
        await outbox.save(event);

        if (!outboundProviderId) return;
        const messages = dataSource.getRepository(SalonMessage);
        const inbound = await messages.findOne({
            where: { providerMessageId },
            relations: ['conversation', 'whatsappAccount'],
        });
        if (!inbound) return;
        const existingOutbound = await messages.findOne({
            where: { providerMessageId: outboundProviderId },
        });
        if (existingOutbound) return;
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
        const outbox = dataSource.getRepository(OutboxEvent);
        const event = await outbox.findOne({
            where: { dedupeKey: `whatsapp:reply:${providerMessageId}` },
        });
        if (!event || event.status === OutboxEventStatus.SENT) return;
        event.status = OutboxEventStatus.FAILED;
        event.attempts += 1;
        event.lastError = reason;
        event.nextAttemptAt = new Date(Date.now() + 60_000);
        await outbox.save(event);
    }

    private async catalogReply(manager: EntityManager, salonId: string) {
        const [services, deals] = await Promise.all([
            manager.getRepository(SalonService).find({
                where: { salon: { id: salonId }, active: true },
                order: { name: 'ASC' },
                take: 20,
            }),
            manager.getRepository(SalonDeal).find({
                where: { salon: { id: salonId }, active: true, available: true },
                relations: ['items', 'items.service'],
                order: { name: 'ASC' },
                take: 10,
            }),
        ]);

        const lines = ['Welcome. Here are our services:'];
        for (const service of services) {
            lines.push(`- ${service.name} (${service.durationMinutes} min)`);
        }
        if (deals.length) {
            lines.push('', 'Deals:');
            for (const deal of deals) {
                const parts = (deal.items ?? [])
                    .map((item) => `${item.quantity}x ${item.service?.name ?? 'Service'}`)
                    .join(', ');
                lines.push(`- ${deal.name}${parts ? ` (${parts})` : ''}`);
            }
        }
        lines.push('', 'Reply with the service or deal name and quantity. Our team will confirm your booking.');
        return lines.join('\n');
    }

    private async upsertCustomer(
        repo: Repository<SalonCustomer>,
        account: SalonWhatsappAccount,
        content: InboundContent,
    ) {
        const phone = (content.phone || content.waId || content.from || 'unknown').replace(/@c\.us$/i, '');
        let customer = await repo.findOne({
            where: { salon: { id: account.salon.id }, phone },
        });
        if (!customer) {
            customer = await repo.save(
                repo.create({
                    salon: account.salon,
                    displayName: content.displayName?.trim() || phone,
                    phone,
                    isWalkIn: false,
                }),
            );
        } else if (content.displayName?.trim() && customer.displayName === customer.phone) {
            customer.displayName = content.displayName.trim();
            await repo.save(customer);
        }
        return customer;
    }

    private async upsertConversation(
        repo: Repository<SalonConversation>,
        account: SalonWhatsappAccount,
        customer: SalonCustomer,
    ) {
        let conversation = await repo.findOne({
            where: {
                whatsappAccount: { id: account.id },
                customer: { id: customer.id },
            },
            relations: ['customer', 'whatsappAccount'],
        });
        if (!conversation) {
            conversation = await repo.save(
                repo.create({
                    whatsappAccount: account,
                    customer,
                    state: ConversationState.IDLE,
                    botPaused: false,
                }),
            );
        }
        return conversation;
    }

    private providerTimestamp(timestamp: string | undefined) {
        if (!timestamp) return null;
        const value = Number(timestamp);
        if (!Number.isFinite(value)) return null;
        return new Date(value < 1e12 ? value * 1000 : value);
    }
}
