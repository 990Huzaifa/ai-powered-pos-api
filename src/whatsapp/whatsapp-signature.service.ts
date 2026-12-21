import { Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';

/** Validates inbound WAHA webhooks via X-Api-Key (same key as WAHA_API_KEY). */
@Injectable()
export class WhatsappSignatureService {
    assertValid(apiKeyHeader: string | undefined): void {
        const expected = process.env.WAHA_API_KEY?.trim() ?? '';
        if (!expected) {
            throw new UnauthorizedException();
        }
        const actual = Buffer.from(apiKeyHeader ?? '');
        const expectedBuffer = Buffer.from(expected);
        if (
            actual.length !== expectedBuffer.length ||
            !timingSafeEqual(actual, expectedBuffer)
        ) {
            throw new UnauthorizedException();
        }
    }
}
