import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { FbrService } from './fbr.service';

@Injectable()
export class FbrRetryCron {
    private readonly logger = new Logger(FbrRetryCron.name);
    private running = false;

    constructor(private readonly fbr: FbrService) {}

    @Cron(CronExpression.EVERY_MINUTE)
    async handle() {
        if (this.running) return;
        this.running = true;
        try {
            await this.fbr.retryPending();
        } catch (error) {
            this.logger.warn(error instanceof Error ? error.message : 'FBR retry failed');
        } finally {
            this.running = false;
        }
    }
}
