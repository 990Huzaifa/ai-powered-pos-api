import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CommonModule } from '../common/common.module';
import { TenantDbConfig } from '../master-db/entities/tenant-db-config.entity';
import { WhatsappQuarantineEvent } from '../master-db/entities/whatsapp-quarantine-event.entity';
import { SqlAgentModule } from '../sql-agent/sql-agent.module';
import { TenantRuntimeModule } from '../tenant-db/tenant-runtime.module';
import { SalonInboxService } from '../tenant/salon/salon-inbox.service';
import { DraftOrderService } from './draft-order.service';
import { InboxRealtimeService } from './inbox-realtime.service';
import { OrderStatusNotifyService } from './order-status-notify.service';
import { TranscriptionService } from './transcription.service';
import { WhatsappAccountResolver } from './whatsapp-account-resolver.service';
import { WhatsappInboxService } from './whatsapp-inbox.service';
import { WhatsappMediaService } from './whatsapp-media.service';
import { WhatsappOutboundService } from './whatsapp-outbound.service';
import { WhatsappSignatureService } from './whatsapp-signature.service';
import { WhatsappAiService } from './whatsapp-ai.service';
import { WhatsappWebhookController } from './whatsapp-webhook.controller';
import { FbrModule } from '../fbr/fbr.module';

@Module({
    imports: [
        CommonModule,
        TenantRuntimeModule,
        SqlAgentModule,
        FbrModule,
        TypeOrmModule.forFeature([TenantDbConfig, WhatsappQuarantineEvent]),
    ],
    controllers: [WhatsappWebhookController],
    providers: [
        WhatsappSignatureService,
        WhatsappAccountResolver,
        WhatsappMediaService,
        WhatsappOutboundService,
        OrderStatusNotifyService,
        InboxRealtimeService,
        TranscriptionService,
        DraftOrderService,
        SalonInboxService,
        WhatsappAiService,
        WhatsappInboxService,
    ],
    exports: [WhatsappOutboundService, OrderStatusNotifyService, InboxRealtimeService, WhatsappAiService],
})
export class WhatsappModule {}
