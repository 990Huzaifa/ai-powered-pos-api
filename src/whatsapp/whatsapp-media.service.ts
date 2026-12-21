import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, rm, writeFile } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { downloadFile } from './waha.client';

const MAX_AUDIO_BYTES = 16 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
    'audio/ogg',
    'audio/mpeg',
    'audio/mp4',
    'audio/aac',
    'audio/amr',
    'audio/opus',
    'audio/webm',
    'audio/wav',
]);

@Injectable()
export class WhatsappMediaService {
    async downloadAudioFromUrl(mediaUrl: string, mimeHint?: string | null): Promise<{
        filePath: string;
        mimeType: string;
        cleanup: () => Promise<void>;
    }> {
        if (!mediaUrl) {
            throw new Error('media_rejected');
        }

        const { bytes, mimeType: downloadedMime } = await downloadFile(mediaUrl);
        const mimeType = (mimeHint || downloadedMime || '').toLowerCase().split(';')[0].trim();
        if (!this.mimeAllowed(mimeType)) {
            throw new Error('media_rejected');
        }
        if (bytes.length === 0 || bytes.length > MAX_AUDIO_BYTES) {
            throw new Error('media_too_large');
        }

        const directory = join(tmpdir(), 'whatsapp-audio', randomUUID());
        const filePath = join(directory, 'audio');
        await mkdir(directory, { recursive: true });
        await writeFile(filePath, bytes);

        return {
            filePath,
            mimeType,
            cleanup: () => rm(directory, { recursive: true, force: true }),
        };
    }

    private mimeAllowed(mimeType: string): boolean {
        return ALLOWED_MIME_TYPES.has(mimeType);
    }
}
