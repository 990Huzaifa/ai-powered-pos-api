import { Injectable } from '@nestjs/common';
import axios from 'axios';
import FormData from 'form-data';
import { createReadStream } from 'fs';

@Injectable()
export class TranscriptionService {
    async transcribe(filePath: string, mimeType: string): Promise<string> {
        const apiKey = process.env.OPENAI_API_KEY ?? '';
        if (!apiKey) {
            throw new Error('transcription_not_configured');
        }

        const model = process.env.OPENAI_TRANSCRIPTION_MODEL || 'whisper-1';
        const form = new FormData();
        form.append('model', model);
        form.append('file', createReadStream(filePath), {
            filename: this.filename(mimeType),
            contentType: mimeType.split(';')[0].trim(),
        });

        const response = await axios.post(
            'https://api.openai.com/v1/audio/transcriptions',
            form,
            {
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    ...form.getHeaders(),
                },
                timeout: 60000,
                maxBodyLength: Infinity,
            },
        );

        const text = response.data?.text;
        if (typeof text !== 'string' || !text.trim()) {
            throw new Error('transcription_empty');
        }
        return text.trim();
    }

    private filename(mimeType: string): string {
        const normalized = mimeType.toLowerCase();
        if (normalized.includes('mpeg')) return 'audio.mp3';
        if (normalized.includes('mp4')) return 'audio.mp4';
        if (normalized.includes('wav')) return 'audio.wav';
        if (normalized.includes('webm')) return 'audio.webm';
        return 'audio.ogg';
    }
}
