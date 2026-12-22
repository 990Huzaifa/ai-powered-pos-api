import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { S3Service } from '../common/s3/s3.service';
import { WhatsappQuarantineEvent } from '../master-db/entities/whatsapp-quarantine-event.entity';
import { Message } from '../tenant-db/entities/message.entity';
import { WebhookEvent } from '../tenant-db/entities/webhook-event.entity';
import { MessageDirection, WebhookEventStatus, WhatsappAccountStatus } from '../tenant-db/enums';
import { WhatsappAccount } from '../tenant-db/entities/whatsapp-account.entity';
import { SalonWhatsappAccount } from '../tenant-db/entities/salon-whatsapp-account.entity';
import { SalonMessage } from '../tenant-db/entities/salon-message.entity';
import { isSalonDb } from '../tenant/salon/salon-db';
import { DraftOrderService } from './draft-order.service';
import { WhatsappAiService } from './whatsapp-ai.service';
import { TranscriptionService } from './transcription.service';
import {
    ResolvedWhatsappAccount,
    WhatsappAccountResolver,
} from './whatsapp-account-resolver.service';
import { WhatsappMediaService } from './whatsapp-media.service';
import { WhatsappOutboundService } from './whatsapp-outbound.service';
import { getPhoneByLid } from './waha.client';
import { extractPushName, resolveSender } from './whatsapp-identity';
import { extractLocation, formatLocationText } from './whatsapp-location';
import { InboxRealtimeService } from './inbox-realtime.service';

type WahaMedia = {
    url?: string | null;
    mimetype?: string | null;
    filename?: string | null;
};

type WahaMessagePayload = {
    id?: string;
    timestamp?: number | string;
    from?: string;
    fromMe?: boolean;
    body?: string | null;
    hasMedia?: boolean;
    media?: WahaMedia | null;
    location?: {
        latitude?: number;
        longitude?: number;
        description?: string | null;
        name?: string | null;
        address?: string | null;
    } | null;
    _data?: Record<string, unknown>;
    ack?: number;
};

type InboxJob = {
    dedupeKey: string;
    session?: string;
    kind: 'message' | 'status' | 'session_status';
    message?: WahaMessagePayload;
    statusId?: string;
    statusValue?: string;
    sessionStatus?: string;
    displayName: string | null;
    payload: Record<string, unknown>;
};

const ACK_STATUS: Record<number, string> = {
    0: 'error',
    1: 'pending',
    2: 'sent',
    3: 'delivered',
    4: 'read',
    5: 'played',
};

@Injectable()
export class WhatsappInboxService {
    private readonly logger = new Logger(WhatsappInboxService.name);

    constructor(
        private readonly resolver: WhatsappAccountResolver,
        private readonly drafts: DraftOrderService,
        private readonly ai: WhatsappAiService,
        private readonly media: WhatsappMediaService,
        private readonly transcription: TranscriptionService,
        private readonly outbound: WhatsappOutboundService,
        private readonly realtime: InboxRealtimeService,
        private readonly s3: S3Service,
        @InjectRepository(WhatsappQuarantineEvent)
        private readonly quarantineRepo: Repository<WhatsappQuarantineEvent>,
    ) {}

    async accept(rawBody: Buffer): Promise<void> {
        const payload = this.parse(rawBody);
        for (const job of this.split(payload)) {
            const resolved = await this.resolver.resolve(job.session);
            if (!resolved) {
                await this.quarantine(
                    job,
                    job.session ? 'unknown_session' : 'missing_session',
                );
                continue;
            }
            // Session status can flip repeatedly — apply immediately, no dedupe lock.
            if (job.kind === 'session_status' && job.sessionStatus) {
                await this.applySessionStatus(resolved, job.sessionStatus);
                continue;
            }
            const shouldProcess = await this.claim(resolved, job);
            if (shouldProcess) {
                void this.process(resolved, job).catch((error) => {
                    this.logger.error(
                        `WhatsApp job ${job.dedupeKey} failed: ${this.safeError(error)}`,
                    );
                });
            }
        }
    }

    private parse(rawBody: Buffer): Record<string, unknown> {
        try {
            const parsed = JSON.parse(rawBody.toString('utf8')) as unknown;
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
                throw new Error('invalid_payload');
            }
            return parsed as Record<string, unknown>;
        } catch {
            throw new Error('invalid_payload');
        }
    }

    private split(payload: Record<string, unknown>): InboxJob[] {
        // WAHA single-event payload
        if (typeof payload.event === 'string') {
            return this.splitWaha(payload);
        }
        return [];
    }

    private splitWaha(payload: Record<string, unknown>): InboxJob[] {
        const event = String(payload.event);
        const session =
            typeof payload.session === 'string' ? payload.session : undefined;
        const body = (payload.payload ?? {}) as WahaMessagePayload & {
            status?: string;
            name?: string;
        };

        if (event === 'session.status') {
            const status = body.status || (payload as { status?: string }).status;
            if (!session || !status) return [];
            return [
                {
                    dedupeKey: `whatsapp:session:${session}:${status}`,
                    session,
                    kind: 'session_status',
                    sessionStatus: String(status),
                    displayName: null,
                    payload: { session, status },
                },
            ];
        }

        if (event === 'message.ack') {
            const id = body.id;
            const ack =
                typeof body.ack === 'number'
                    ? body.ack
                    : Number((body as { ack?: unknown }).ack);
            if (!id || !Number.isFinite(ack)) return [];
            return [
                {
                    dedupeKey: `whatsapp:status:${id}:${ack}`,
                    session,
                    kind: 'status',
                    statusId: id,
                    statusValue: ACK_STATUS[ack] || String(ack),
                    displayName: null,
                    payload: { session, id, ack },
                },
            ];
        }

        if (event === 'message' || event === 'message.any') {
            if (!body.id || !body.from || body.fromMe) return [];
            const displayName = extractPushName(
                body as unknown as Record<string, unknown>,
                body._data ?? null,
            );
            return [
                {
                    dedupeKey: `whatsapp:message:${body.id}`,
                    session,
                    kind: 'message',
                    message: body,
                    displayName,
                    payload: { session, message: body, displayName },
                },
            ];
        }

        return [];
    }

    private async claim(resolved: ResolvedWhatsappAccount, job: InboxJob): Promise<boolean> {
        const repo = resolved.dataSource.getRepository(WebhookEvent);
        try {
            await repo.save(
                repo.create({
                    source: 'whatsapp',
                    dedupeKey: job.dedupeKey,
                    payload: job.payload,
                    status: WebhookEventStatus.PROCESSING,
                    attempts: 1,
                    receivedAt: new Date(),
                }),
            );
            return true;
        } catch (error) {
            if (!this.isUniqueViolation(error)) {
                throw error;
            }
        }

        const existing = await repo.findOne({ where: { dedupeKey: job.dedupeKey } });
        if (
            !existing ||
            existing.status === WebhookEventStatus.PROCESSED ||
            existing.status === WebhookEventStatus.PROCESSING
        ) {
            return false;
        }
        existing.status = WebhookEventStatus.PROCESSING;
        existing.attempts += 1;
        existing.lastError = null;
        await repo.save(existing);
        return true;
    }

    private async process(resolved: ResolvedWhatsappAccount, job: InboxJob): Promise<void> {
        try {
            if (job.kind === 'session_status' && job.sessionStatus) {
                await this.applySessionStatus(resolved, job.sessionStatus);
            } else if (job.kind === 'status' && job.statusId && job.statusValue) {
                await this.applyStatus(resolved, job.statusId, job.statusValue);
            } else if (job.kind === 'message' && job.message?.id && job.message.from) {
                await this.processMessage(resolved, job);
            }
            await this.finish(resolved, job.dedupeKey, WebhookEventStatus.PROCESSED, null);
        } catch (error) {
            await this.finish(
                resolved,
                job.dedupeKey,
                WebhookEventStatus.FAILED,
                this.safeError(error),
            );
            throw error;
        }
    }

    private async applySessionStatus(
        resolved: ResolvedWhatsappAccount,
        status: string,
    ): Promise<void> {
        if (isSalonDb(resolved.dataSource)) {
            const repo = resolved.dataSource.getRepository(SalonWhatsappAccount);
            const account = await repo.findOne({ where: { id: resolved.account.id } });
            if (!account) return;
            this.applyAccountStatus(account, status);
            await repo.save(account);
            return;
        }
        const repo = resolved.dataSource.getRepository(WhatsappAccount);
        const account = await repo.findOne({ where: { id: resolved.account.id } });
        if (!account) return;
        this.applyAccountStatus(account, status);
        await repo.save(account);
    }

    private applyAccountStatus(
        account: { status: WhatsappAccountStatus; lastHealthAt: Date | null },
        status: string,
    ) {
        if (status === 'WORKING') {
            account.status = WhatsappAccountStatus.ACTIVE;
        } else if (status === 'FAILED' || status === 'STOPPED') {
            account.status = WhatsappAccountStatus.DISCONNECTED;
        } else if (status === 'SCAN_QR_CODE' || status === 'STARTING') {
            account.status = WhatsappAccountStatus.PENDING;
        }
        account.lastHealthAt = new Date();
    }

    private async processMessage(resolved: ResolvedWhatsappAccount, job: InboxJob): Promise<void> {
        const message = job.message;
        if (!message?.id || !message.from) {
            return;
        }

        let text = message.body?.trim() || null;
        const mediaUrl = message.hasMedia ? message.media?.url ?? null : null;
        const mimeType = message.media?.mimetype?.toLowerCase().split(';')[0].trim() || '';
        const isAudio = Boolean(mediaUrl && mimeType.startsWith('audio/'));
        const isImage = Boolean(
            mediaUrl &&
                !isAudio &&
                (mimeType.startsWith('image/') || (!mimeType && Boolean(message.hasMedia))),
        );

        if (isAudio && mediaUrl) {
            text = await this.transcribeAudio(mediaUrl, mimeType);
        }

        // WAHA often sends lat/lng as strings; NOWEB also nests degrees* under _data.
        const extracted = extractLocation(message as unknown as Record<string, unknown>);
        const location = extracted
            ? {
                  latitude: extracted.latitude,
                  longitude: extracted.longitude,
                  name: extracted.name,
                  address: extracted.address,
              }
            : null;
        if (location && !text) {
            text = formatLocationText(extracted!);
        }

        const sender = await resolveSender(
            resolved.session,
            message.from,
            message._data ?? null,
            getPhoneByLid,
            message as unknown as Record<string, unknown>,
        );

        const inboundType = location ? 'location' : isAudio ? 'audio' : isImage ? 'image' : 'text';
        const industry = isSalonDb(resolved.dataSource) ? 'salon' : 'restaurant';
        const previousText = await this.previousInboundText(
            resolved,
            sender.phone || sender.waId || sender.replyTo,
            message.id,
        );
        const understood = await this.ai.understand({
            industry,
            text,
            type: inboundType,
            previousText,
        });
        const flowText = this.ai.textForFlow(understood, text);

        const draft = await this.drafts.recordAndBuildReply(
            resolved.dataSource,
            resolved.account,
            {
                providerMessageId: message.id,
                from: sender.replyTo,
                waId: sender.waId,
                phone: sender.phone,
                type: inboundType,
                text,
                flowText,
                mediaId: mediaUrl,
                mediaMime: mimeType || null,
                timestamp:
                    message.timestamp != null ? String(message.timestamp) : undefined,
                displayName: sender.pushName || job.displayName,
                location,
            },
            resolved.tenantId,
        );
        void this.realtime.notifyByProviderId(
            resolved.tenantId,
            resolved.dataSource,
            message.id,
        );

        if (draft.alreadySent) {
            return;
        }

        const replyText = await this.ai.finishReply({
            tenantId: resolved.tenantId,
            context: draft.context,
            originalText: text,
            previousText,
            understood,
            operationalReply: draft.replyText,
            imageCount: draft.imageKeys.length,
        });
        if (replyText !== draft.replyText) {
            draft.replyText = replyText;
            await this.drafts.updateQueuedReply(resolved.dataSource, message.id, replyText);
        }

        try {
            for (const key of draft.imageKeys) {
                const link = await this.s3.getPresignedGetObjectUrl(key, 60 * 60);
                await this.outbound.sendImage({
                    session: resolved.session,
                    to: message.from,
                    link,
                });
            }
            const outboundId = await this.outbound.sendText({
                session: resolved.session,
                to: message.from,
                body: draft.replyText,
            });
            await this.drafts.markReplySent(resolved.dataSource, message.id, outboundId);
            if (outboundId) {
                void this.realtime.notifyByProviderId(
                    resolved.tenantId,
                    resolved.dataSource,
                    outboundId,
                );
            }
        } catch (error) {
            await this.drafts.markReplyFailed(
                resolved.dataSource,
                message.id,
                this.safeError(error),
            );
            throw error;
        }
    }

    private async transcribeAudio(mediaUrl: string, mimeType: string): Promise<string> {
        const downloaded = await this.media.downloadAudioFromUrl(mediaUrl, mimeType);
        try {
            return await this.transcription.transcribe(downloaded.filePath, downloaded.mimeType);
        } finally {
            await downloaded.cleanup();
        }
    }

    private async applyStatus(
        resolved: ResolvedWhatsappAccount,
        providerMessageId: string,
        status: string,
    ): Promise<void> {
        if (isSalonDb(resolved.dataSource)) {
            const messages = resolved.dataSource.getRepository(SalonMessage);
            const message = await messages.findOne({
                where: {
                    providerMessageId,
                    whatsappAccount: { id: resolved.account.id },
                },
            });
            if (!message) return;
            message.status = status;
            await messages.save(message);
            return;
        }
        const messages = resolved.dataSource.getRepository(Message);
        const message = await messages.findOne({
            where: {
                providerMessageId,
                whatsappAccount: { id: resolved.account.id },
            },
        });
        if (!message) {
            return;
        }
        message.status = status;
        await messages.save(message);
    }

    private async finish(
        resolved: ResolvedWhatsappAccount,
        dedupeKey: string,
        status: WebhookEventStatus,
        lastError: string | null,
    ): Promise<void> {
        const repo = resolved.dataSource.getRepository(WebhookEvent);
        const event = await repo.findOne({ where: { dedupeKey } });
        if (!event) {
            return;
        }
        event.status = status;
        event.lastError = lastError;
        event.processedAt = status === WebhookEventStatus.PROCESSED ? new Date() : null;
        await repo.save(event);
    }

    private async quarantine(job: InboxJob, reason: string): Promise<void> {
        try {
            await this.quarantineRepo.save(
                this.quarantineRepo.create({
                    phoneNumberId: job.session ?? null,
                    dedupeKey: job.dedupeKey,
                    payload: job.payload,
                    reason,
                    receivedAt: new Date(),
                }),
            );
        } catch (error) {
            if (this.isUniqueViolation(error)) {
                return;
            }
            throw error;
        }
        this.logger.warn(`Quarantined WhatsApp event ${job.dedupeKey} (${reason})`);
    }

    private async previousInboundText(
        resolved: ResolvedWhatsappAccount,
        customerKey: string,
        currentProviderMessageId: string,
    ): Promise<string | null> {
        if (isSalonDb(resolved.dataSource)) {
            const rows = await resolved.dataSource.getRepository(SalonMessage).find({
                where: {
                    direction: MessageDirection.INBOUND,
                    conversation: { customer: { phone: customerKey.replace(/@c\.us$/i, '') } },
                },
                order: { createdAt: 'DESC' },
                take: 5,
            });
            return (
                rows.find((row) => row.providerMessageId !== currentProviderMessageId && row.text?.trim())
                    ?.text ?? null
            );
        }
        const rows = await resolved.dataSource.getRepository(Message).find({
            where: {
                direction: MessageDirection.INBOUND,
                conversation: { customer: { waId: customerKey } },
            },
            order: { createdAt: 'DESC' },
            take: 5,
        });
        return (
            rows.find((row) => row.providerMessageId !== currentProviderMessageId && row.text?.trim())
                ?.text ?? null
        );
    }

    private isUniqueViolation(error: unknown): boolean {
        if (typeof error !== 'object' || error === null) {
            return false;
        }
        const candidate = error as { code?: string; driverError?: { code?: string } };
        return candidate.code === '23505' || candidate.driverError?.code === '23505';
    }

    private safeError(error: unknown): string {
        if (!(error instanceof Error)) {
            return 'processing_failed';
        }
        if (
            error.message.startsWith('media_') ||
            error.message.startsWith('transcription_')
        ) {
            return error.message;
        }
        return 'processing_failed';
    }
}
