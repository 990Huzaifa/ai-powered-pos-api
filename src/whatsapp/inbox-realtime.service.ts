import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PusherService } from '../common/pusher/pusher.service';
import { Message } from '../tenant-db/entities/message.entity';

export const inboxChannelName = (tenantId: string) =>
    `private-tenant-${tenantId}-inbox`;

@Injectable()
export class InboxRealtimeService {
    private readonly logger = new Logger(InboxRealtimeService.name);

    constructor(private readonly pusher: PusherService) {}

    async notifyByProviderId(
        tenantId: string,
        db: DataSource,
        providerMessageId: string,
    ): Promise<void> {
        if (!tenantId || !providerMessageId) return;
        try {
            const message = await db.getRepository(Message).findOne({
                where: { providerMessageId },
                relations: [
                    'conversation',
                    'conversation.customer',
                    'whatsappAccount',
                    'whatsappAccount.branch',
                ],
            });
            if (!message?.conversation) return;

            const preview = (message.text ?? '').trim().slice(0, 120);
            await this.pusher.trigger(inboxChannelName(tenantId), 'inbox.message', {
                conversationId: message.conversation.id,
                messageId: message.id,
                direction: message.direction,
                type: message.type,
                preview:
                    preview ||
                    (message.type === 'image'
                        ? 'Photo'
                        : message.type === 'location'
                          ? 'Location'
                          : 'New message'),
                customerName:
                    message.conversation.customer?.displayName ||
                    message.conversation.customer?.phone ||
                    'Customer',
                branchId: message.whatsappAccount?.branch?.id ?? null,
                createdAt: message.createdAt,
            });
        } catch (error) {
            this.logger.warn(
                `Inbox pusher notify failed: ${
                    error instanceof Error ? error.message : String(error)
                }`,
            );
        }
    }
}
