import { Injectable } from '@nestjs/common';
import * as waha from './waha.client';

@Injectable()
export class WhatsappOutboundService {
    async sendText(input: {
        session: string;
        to: string;
        body: string;
    }): Promise<string | null> {
        return waha.sendText({
            session: input.session,
            chatId: input.to,
            text: input.body,
        });
    }

    async sendImage(input: {
        session: string;
        to: string;
        link: string;
        caption?: string;
    }): Promise<string | null> {
        return waha.sendImage({
            session: input.session,
            chatId: input.to,
            url: input.link,
            caption: input.caption,
        });
    }
}
