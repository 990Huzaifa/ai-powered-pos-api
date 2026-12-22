import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { S3Service } from 'src/common/s3/s3.service';
import { Cart } from 'src/tenant-db/entities/cart.entity';
import { Conversation } from 'src/tenant-db/entities/conversation.entity';
import { Message } from 'src/tenant-db/entities/message.entity';
import { Order } from 'src/tenant-db/entities/order.entity';
import { SalonConversation } from 'src/tenant-db/entities/salon-conversation.entity';
import { SalonMessage } from 'src/tenant-db/entities/salon-message.entity';
import { User } from 'src/tenant-db/entities/user.entity';
import { isSalonDb } from '../salon/salon-db';
import {
    assertBranchAllowed,
    BranchAccess,
    BranchScope,
    scopeBranchIds,
} from '../branches/branch-access';
import { ConversationQueryDto, UpdateConversationDto } from './dto/conversations.dto';

const clean = <T extends { humanOwner?: User | null }>(c: T): T => {
    if (c.humanOwner) {
        const { passwordHash: _hash, ...owner } = c.humanOwner;
        c.humanOwner = owner as User;
    }
    return c;
};

@Injectable()
export class ConversationsService {
    constructor(private readonly s3: S3Service) {}

    async list(db: DataSource, q: ConversationQueryDto, scope: BranchScope) {
        const branchIds = scopeBranchIds(scope.branch, scope.access, q.branchId);
        if (isSalonDb(db)) {
            const rows = await db.getRepository(SalonConversation).find({
                where: {
                    ...(q.state ? { state: q.state } : {}),
                    ...(branchIds
                        ? { whatsappAccount: { branch: { id: In(branchIds) } } }
                        : {}),
                },
                relations: ['customer', 'humanOwner'],
                order: { updatedAt: 'DESC' },
                take: 200,
            });
            return rows.map(clean);
        }
        const rows = await db.getRepository(Conversation).find({
            where: {
                ...(q.state ? { state: q.state } : {}),
                ...(branchIds
                    ? { whatsappAccount: { branch: { id: In(branchIds) } } }
                    : {}),
            },
            relations: ['customer', 'humanOwner'],
            order: { updatedAt: 'DESC' },
            take: 200,
        });
        return rows.map(clean);
    }

    async get(db: DataSource, id: string, access: BranchAccess) {
        const conversation = await this.find(db, id, access);
        const messages = isSalonDb(db)
            ? await db.getRepository(SalonMessage).find({
                  where: { conversation: { id } },
                  order: { createdAt: 'ASC' },
              })
            : await db.getRepository(Message).find({
                  where: { conversation: { id } },
                  order: { createdAt: 'ASC' },
              });
        return {
            ...clean(conversation),
            messages: await Promise.all(messages.map((row) => this.withMedia(row))),
        };
    }

    private async withMedia(message: Message | SalonMessage) {
        let mediaUrl: string | null = null;
        if (message.mediaKey) {
            try {
                mediaUrl = await this.s3.getPresignedGetObjectUrl(message.mediaKey, 60 * 60);
            } catch {
                mediaUrl = null;
            }
        } else if (message.mediaId?.startsWith('http')) {
            mediaUrl = message.mediaId;
        }
        return { ...message, mediaUrl };
    }

    async update(
        db: DataSource,
        id: string,
        dto: UpdateConversationDto,
        access: BranchAccess,
    ) {
        const conversation = await this.find(db, id, access);

        if (dto.botPaused !== undefined) conversation.botPaused = dto.botPaused;
        if (dto.state !== undefined) conversation.state = dto.state;
        if (dto.humanOwnerId !== undefined) {
            if (dto.humanOwnerId === null) {
                conversation.humanOwner = null;
            } else {
                const owner = await db
                    .getRepository(User)
                    .findOne({ where: { id: dto.humanOwnerId, isActive: true } });
                if (!owner) throw new BadRequestException('Invalid human owner');
                conversation.humanOwner = owner;
            }
        }
        conversation.version += 1;
        if (isSalonDb(db)) {
            await db.getRepository(SalonConversation).save(conversation as SalonConversation);
        } else {
            await db.getRepository(Conversation).save(conversation as Conversation);
        }
        return this.get(db, id, access);
    }

    async remove(db: DataSource, id: string, access: BranchAccess) {
        await this.find(db, id, access);
        await this.deleteConversation(db, id);
        return { deleted: true, id };
    }

    async clearAll(db: DataSource, scope: BranchScope) {
        const branchIds = scopeBranchIds(scope.branch, scope.access, undefined);
        const rows = isSalonDb(db)
            ? await db.getRepository(SalonConversation).find({
                  where: branchIds
                      ? { whatsappAccount: { branch: { id: In(branchIds) } } }
                      : {},
                  relations: ['whatsappAccount', 'whatsappAccount.branch'],
              })
            : await db.getRepository(Conversation).find({
                  where: branchIds
                      ? { whatsappAccount: { branch: { id: In(branchIds) } } }
                      : {},
                  relations: ['whatsappAccount', 'whatsappAccount.branch'],
              });
        for (const row of rows) {
            await this.deleteConversation(db, row.id);
        }
        return { deleted: rows.length };
    }

    private async deleteConversation(db: DataSource, id: string) {
        await db.transaction(async (manager) => {
            if (isSalonDb(db)) {
                await manager.getRepository(SalonMessage).delete({ conversation: { id } });
                await manager.getRepository(SalonConversation).delete({ id });
                return;
            }
            const carts = await manager.getRepository(Cart).find({
                where: { conversation: { id } },
                select: ['id'],
            });
            const cartIds = carts.map((c) => c.id);
            // orders.cartId is RESTRICT — detach orders before deleting carts
            if (cartIds.length) {
                await manager
                    .createQueryBuilder()
                    .update(Order)
                    .set({ cart: null })
                    .where('"cartId" IN (:...cartIds)', { cartIds })
                    .execute();
                await manager.getRepository(Cart).delete({ id: In(cartIds) });
            }
            await manager.getRepository(Message).delete({ conversation: { id } });
            await manager.getRepository(Conversation).delete({ id });
        });
    }

    private async find(db: DataSource, id: string, access: BranchAccess) {
        const conversation = isSalonDb(db)
            ? await db.getRepository(SalonConversation).findOne({
                  where: { id },
                  relations: ['customer', 'humanOwner', 'whatsappAccount', 'whatsappAccount.branch'],
              })
            : await db.getRepository(Conversation).findOne({
                  where: { id },
                  relations: ['customer', 'humanOwner', 'whatsappAccount', 'whatsappAccount.branch'],
              });
        if (!conversation) throw new NotFoundException('Conversation not found');
        assertBranchAllowed(access, conversation.whatsappAccount?.branch?.id);
        return conversation;
    }
}
