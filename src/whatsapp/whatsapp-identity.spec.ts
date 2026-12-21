import {
    extractPushName,
    extractSenderPn,
    resolveSenderSync,
    toE164Phone,
    toPhoneChatId,
} from './whatsapp-identity';

describe('whatsapp-identity', () => {
    it('builds +phone from @c.us id', () => {
        expect(toE164Phone('923043194484@c.us')).toBe('+923043194484');
        expect(toPhoneChatId('+92 304 3194484')).toBe('923043194484@c.us');
        expect(toPhoneChatId('923043194484@s.whatsapp.net')).toBe('923043194484@c.us');
    });

    it('rejects @lid as phone', () => {
        expect(toE164Phone('1030876094603@lid')).toBeNull();
        expect(toPhoneChatId('1030876094603@lid')).toBeNull();
    });

    it('reads senderPn / remoteJidAlt from NOWEB payload', () => {
        expect(
            extractSenderPn({
                key: { senderPn: '923043194484@c.us' },
            }),
        ).toBe('923043194484@c.us');
        expect(
            extractSenderPn({
                key: { remoteJidAlt: '923043194484@s.whatsapp.net' },
            }),
        ).toBe('923043194484@c.us');
    });

    it('reads pushName from _data', () => {
        expect(
            extractPushName(
                { from: '1030876094603@lid' },
                { pushName: 'syedhuzaifaali', notifyName: 'ignored' },
            ),
        ).toBe('syedhuzaifaali');
        expect(extractPushName({ pushName: '1030@lid' }, null)).toBeNull();
    });

    it('prefers phone chat id over lid and keeps pushName', () => {
        const resolved = resolveSenderSync(
            '1030876094603@lid',
            { key: { remoteJidAlt: '923043194484@s.whatsapp.net' }, pushName: 'Ali' },
            null,
        );
        expect(resolved).toEqual({
            replyTo: '1030876094603@lid',
            waId: '923043194484@c.us',
            phone: '+923043194484',
            pushName: 'Ali',
        });
    });
});
