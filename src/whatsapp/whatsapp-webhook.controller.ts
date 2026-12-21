import {
    BadRequestException,
    Controller,
    Post,
    Req,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { WhatsappInboxService } from './whatsapp-inbox.service';
import { WhatsappSignatureService } from './whatsapp-signature.service';

@Controller('webhooks/whatsapp')
export class WhatsappWebhookController {
    constructor(
        private readonly signatures: WhatsappSignatureService,
        private readonly inbox: WhatsappInboxService,
    ) {}

    @Post()
    async receive(@Req() request: RawBodyRequest<Request>): Promise<{ received: true }> {
        this.signatures.assertValid(
            request.header('x-api-key') ?? undefined,
        );
        const rawBody = request.rawBody;
        if (!rawBody || rawBody.length === 0) {
            throw new BadRequestException('Raw body missing');
        }
        try {
            await this.inbox.accept(rawBody);
        } catch (error) {
            if (error instanceof Error && error.message === 'invalid_payload') {
                throw new BadRequestException('Invalid webhook payload');
            }
            throw error;
        }
        return { received: true };
    }
}
