import axios, { AxiosError } from 'axios';

export class WahaError extends Error {
    constructor(
        message: string,
        readonly status?: number,
    ) {
        super(message);
        this.name = 'WahaError';
    }
}

function baseUrl(): string {
    const url = process.env.WAHA_BASE_URL?.trim().replace(/\/$/, '');
    if (!url) {
        throw new WahaError('WAHA_BASE_URL is not configured');
    }
    return url;
}

function apiKey(): string {
    const key = process.env.WAHA_API_KEY?.trim();
    if (!key) {
        throw new WahaError('WAHA_API_KEY is not configured');
    }
    return key;
}

function headers() {
    return {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Api-Key': apiKey(),
    };
}

function wahaMessage(err: unknown): WahaError {
    if (err instanceof AxiosError) {
        const data = err.response?.data as
            | { message?: string; error?: string }
            | string
            | undefined;
        const msg =
            typeof data === 'string'
                ? data
                : data?.message || data?.error || err.message;
        return new WahaError(msg || 'WAHA request failed', err.response?.status);
    }
    return new WahaError(err instanceof Error ? err.message : 'WAHA request failed');
}

async function request<T>(
    method: 'get' | 'post' | 'put' | 'delete',
    path: string,
    body?: unknown,
    params?: Record<string, string>,
): Promise<T> {
    try {
        const { data } = await axios.request<T>({
            method,
            url: `${baseUrl()}${path}`,
            headers: headers(),
            data: body,
            params,
            timeout: 30000,
            responseType: 'json',
        });
        return data;
    } catch (err) {
        throw wahaMessage(err);
    }
}

export function toChatId(to: string): string {
    const raw = to.trim();
    if (raw.includes('@')) return raw;
    const digits = raw.replace(/\D/g, '');
    return `${digits}@c.us`;
}

export type WahaSession = {
    name: string;
    status?: string;
    me?: { id?: string; pushName?: string } | null;
};

export type WahaQrResponse = {
    mimetype?: string;
    data?: string;
};

function webhookConfig(webhookUrl: string) {
    return {
        url: webhookUrl,
        events: ['message', 'message.ack', 'session.status'],
        customHeaders: [
            { name: 'X-Api-Key', value: apiKey() },
            // ngrok free browser interstitial bypass
            { name: 'ngrok-skip-browser-warning', value: 'true' },
        ],
    };
}

/** NOWEB store needed for lids/contacts → phone resolution. */
function sessionConfig(webhookUrl: string) {
    return {
        webhooks: [webhookConfig(webhookUrl)],
        noweb: {
            store: {
                enabled: true,
                fullSync: false,
            },
        },
    };
}

export async function createSession(input: {
    name: string;
    webhookUrl: string;
}): Promise<WahaSession> {
    return request<WahaSession>('post', '/api/sessions', {
        name: input.name,
        config: sessionConfig(input.webhookUrl),
    });
}

export async function getSession(name: string): Promise<WahaSession | null> {
    try {
        return await request<WahaSession>(
            'get',
            `/api/sessions/${encodeURIComponent(name)}`,
        );
    } catch (err) {
        if (err instanceof WahaError && err.status === 404) return null;
        throw err;
    }
}

export async function startSession(name: string): Promise<WahaSession> {
    return request<WahaSession>(
        'post',
        `/api/sessions/${encodeURIComponent(name)}/start`,
    );
}

export async function stopSession(name: string): Promise<void> {
    await request('post', `/api/sessions/${encodeURIComponent(name)}/stop`);
}

export async function restartSession(name: string): Promise<WahaSession> {
    return request<WahaSession>(
        'post',
        `/api/sessions/${encodeURIComponent(name)}/restart`,
    );
}

export async function updateSessionWebhooks(
    name: string,
    webhookUrl: string,
): Promise<WahaSession> {
    return request<WahaSession>(
        'put',
        `/api/sessions/${encodeURIComponent(name)}`,
        {
            name,
            config: sessionConfig(webhookUrl),
        },
    );
}

export async function getQr(session: string): Promise<WahaQrResponse> {
    return request<WahaQrResponse>(
        'get',
        `/api/${encodeURIComponent(session)}/auth/qr`,
        undefined,
    );
}

/** Map `@lid` → phone chat id (`digits@c.us`). Returns null when unknown. */
export async function getPhoneByLid(
    session: string,
    lid: string,
): Promise<string | null> {
    const encoded = encodeURIComponent(lid.trim());
    try {
        const data = await request<{ lid?: string; pn?: string | null }>(
            'get',
            `/api/${encodeURIComponent(session)}/lids/${encoded}`,
        );
        const pn = data?.pn?.trim();
        if (!pn || pn.toLowerCase().endsWith('@lid')) return null;
        const digits = pn.replace(/\D/g, '') || pn.split('@')[0]?.replace(/\D/g, '');
        if (!digits || digits.length < 8) return null;
        return `${digits}@c.us`;
    } catch (err) {
        // 400 when NOWEB store is disabled; treat as unresolved
        if (err instanceof WahaError && (err.status === 404 || err.status === 400)) {
            return null;
        }
        throw err;
    }
}

export async function sendText(input: {
    session: string;
    chatId: string;
    text: string;
}): Promise<string | null> {
    const data = await request<{ id?: string; key?: { id?: string } }>(
        'post',
        '/api/sendText',
        {
            session: input.session,
            chatId: toChatId(input.chatId),
            text: input.text,
        },
    );
    return data?.id || data?.key?.id || null;
}

export async function sendImage(input: {
    session: string;
    chatId: string;
    url: string;
    caption?: string;
}): Promise<string | null> {
    const data = await request<{ id?: string; key?: { id?: string } }>(
        'post',
        '/api/sendImage',
        {
            session: input.session,
            chatId: toChatId(input.chatId),
            file: {
                mimetype: 'image/jpeg',
                url: input.url,
                filename: 'menu.jpg',
            },
            ...(input.caption ? { caption: input.caption } : {}),
        },
    );
    return data?.id || data?.key?.id || null;
}

export function resolveWahaMediaUrl(fileUrl: string): string {
    const trimmed = fileUrl.trim();
    if (!trimmed) return trimmed;

    if (!/^https?:\/\//i.test(trimmed)) {
        return `${baseUrl()}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
    }

    try {
        const parsed = new URL(trimmed);
        const host = parsed.hostname.toLowerCase();
        const localHost =
            host === 'localhost' ||
            host === '127.0.0.1' ||
            host === '0.0.0.0' ||
            host === '::1';
        const wahaHost = new URL(baseUrl()).hostname.toLowerCase();
        if (localHost || (parsed.pathname.startsWith('/api/files/') && host !== wahaHost)) {
            return `${baseUrl()}${parsed.pathname}${parsed.search}`;
        }
    } catch {
        return trimmed;
    }

    return trimmed;
}

export async function downloadFile(
    fileUrl: string,
): Promise<{ bytes: Buffer; mimeType: string }> {
    const absolute = resolveWahaMediaUrl(fileUrl);
    try {
        const response = await axios.get<ArrayBuffer>(absolute, {
            headers: { 'X-Api-Key': apiKey() },
            responseType: 'arraybuffer',
            timeout: 20000,
            maxContentLength: 16 * 1024 * 1024,
        });
        const mimeType =
            String(response.headers['content-type'] || 'application/octet-stream')
                .split(';')[0]
                .trim() || 'application/octet-stream';
        return { bytes: Buffer.from(response.data), mimeType };
    } catch (err) {
        throw wahaMessage(err);
    }
}

export function isWahaConfigured(): boolean {
    return Boolean(
        process.env.WAHA_BASE_URL?.trim() && process.env.WAHA_API_KEY?.trim(),
    );
}

export function publicWebhookUrl(): string {
    const explicit = process.env.WAHA_WEBHOOK_URL?.trim();
    if (explicit) return explicit.replace(/\/$/, '');
    const publicApi = process.env.PUBLIC_API_URL?.trim().replace(/\/$/, '');
    if (publicApi) return `${publicApi}/webhooks/whatsapp`;
    throw new WahaError(
        'Set WAHA_WEBHOOK_URL or PUBLIC_API_URL so WAHA can reach this API',
    );
}
