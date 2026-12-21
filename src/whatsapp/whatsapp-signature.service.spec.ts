import { UnauthorizedException } from '@nestjs/common';
import { WhatsappSignatureService } from './whatsapp-signature.service';

describe('WhatsappSignatureService', () => {
    const service = new WhatsappSignatureService();

    beforeEach(() => {
        process.env.WAHA_API_KEY = 'test-waha-key';
    });

    it('accepts a matching API key', () => {
        expect(() => service.assertValid('test-waha-key')).not.toThrow();
    });

    it('rejects a missing or mismatched API key', () => {
        expect(() => service.assertValid(undefined)).toThrow(UnauthorizedException);
        expect(() => service.assertValid('wrong')).toThrow(UnauthorizedException);
    });
});
