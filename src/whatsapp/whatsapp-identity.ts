/** WhatsApp chat / LID helpers — prefer @c.us phone ids over @lid. */

export type ResolvedWhatsappSender = {
    /** Raw chat id from the webhook (use for replies). */
    replyTo: string;
    /** Stable customer key — prefer digits@c.us when known. */
    waId: string;
    /** E.164-ish phone (+digits), or null if only LID is known. */
    phone: string | null;
    /** WhatsApp push / notify name when present. */
    pushName: string | null;
};

export function digitsOnly(value: string): string {
    return value.replace(/\D/g, '');
}

function isLidId(value: string): boolean {
    return value.trim().toLowerCase().endsWith('@lid');
}

/** Normalize WA ids: `@s.whatsapp.net` → `@c.us`. */
export function normalizeChatId(value: string | null | undefined): string | null {
    if (!value?.trim()) return null;
    const raw = value.trim();
    if (isLidId(raw)) return null;
    const lower = raw.toLowerCase();
    if (lower.endsWith('@s.whatsapp.net')) {
        const digits = digitsOnly(raw.split('@')[0] ?? '');
        return digits.length >= 8 ? `${digits}@c.us` : null;
    }
    if (lower.endsWith('@c.us')) {
        const digits = digitsOnly(raw.split('@')[0] ?? '');
        return digits.length >= 8 ? `${digits}@c.us` : null;
    }
    const digits = digitsOnly(raw.includes('@') ? raw.split('@')[0] : raw);
    return digits.length >= 8 ? `${digits}@c.us` : null;
}

/** `923001234567@c.us` / `+92 300...` → `+923001234567`; LID → null. */
export function toE164Phone(value: string | null | undefined): string | null {
    const chatId = normalizeChatId(value);
    if (!chatId) {
        if (!value?.trim() || isLidId(value)) return null;
        const digits = digitsOnly(value);
        return digits.length >= 8 ? `+${digits}` : null;
    }
    return `+${digitsOnly(chatId)}`;
}

/** Any phone-ish value → `digits@c.us`; LID / invalid → null. */
export function toPhoneChatId(value: string | null | undefined): string | null {
    return normalizeChatId(value);
}

function asRecord(value: unknown): Record<string, unknown> | null {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null;
}

function firstString(...values: unknown[]): string | null {
    for (const value of values) {
        if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
}

/** Prefer pushName / notifyName — never treat chat ids as a name. */
export function extractPushName(
    body: Record<string, unknown> | null | undefined,
    data?: Record<string, unknown> | null,
): string | null {
    const nested = data ?? asRecord(body?._data);
    const name = firstString(
        body?.pushName,
        body?.notifyName,
        nested?.pushName,
        nested?.notifyName,
        asRecord(body?.contact)?.pushname,
        asRecord(body?.contact)?.name,
    );
    if (!name) return null;
    if (name.includes('@')) return null;
    return name;
}

/** NOWEB: senderPn / remoteJidAlt often carry the real phone JID. */
export function extractSenderPn(data: Record<string, unknown> | null | undefined): string | null {
    if (!data) return null;
    const key = asRecord(data.key);
    const candidates = [
        key?.senderPn,
        key?.participantPn,
        key?.remoteJidAlt,
        key?.participantAlt,
        data.senderPn,
        data.participantPn,
        asRecord(data.Info)?.SenderAlt,
        asRecord(data.info)?.senderAlt,
    ];
    for (const candidate of candidates) {
        if (typeof candidate !== 'string' || !candidate.trim()) continue;
        const chatId = toPhoneChatId(candidate.trim());
        if (chatId) return chatId;
    }
    return null;
}

export function resolveSenderSync(
    from: string,
    data?: Record<string, unknown> | null,
    body?: Record<string, unknown> | null,
): ResolvedWhatsappSender {
    const replyTo = from.trim();
    const pushName = extractPushName(body, data);
    const fromPhoneChat = toPhoneChatId(replyTo);
    if (fromPhoneChat) {
        return {
            replyTo,
            waId: fromPhoneChat,
            phone: toE164Phone(fromPhoneChat),
            pushName,
        };
    }

    const senderPn = extractSenderPn(data);
    if (senderPn) {
        return {
            replyTo,
            waId: senderPn,
            phone: toE164Phone(senderPn),
            pushName,
        };
    }

    return {
        replyTo,
        waId: replyTo,
        phone: null,
        pushName,
    };
}

type LidLookup = (session: string, lid: string) => Promise<string | null>;

/** Resolve sender; falls back to WAHA lids API when webhook only has `@lid`. */
export async function resolveSender(
    session: string,
    from: string,
    data: Record<string, unknown> | null | undefined,
    lookupLid: LidLookup,
    body?: Record<string, unknown> | null,
): Promise<ResolvedWhatsappSender> {
    const sync = resolveSenderSync(from, data, body);
    if (sync.phone) return sync;

    const replyTo = from.trim();
    if (!isLidId(replyTo)) return sync;

    try {
        const pn = await lookupLid(session, replyTo);
        const chatId = toPhoneChatId(pn);
        if (!chatId) return sync;
        return {
            replyTo,
            waId: chatId,
            phone: toE164Phone(chatId),
            pushName: sync.pushName,
        };
    } catch {
        return sync;
    }
}
