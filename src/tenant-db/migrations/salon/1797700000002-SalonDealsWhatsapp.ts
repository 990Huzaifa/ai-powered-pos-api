import { MigrationInterface, QueryRunner } from 'typeorm';

export class SalonDealsWhatsapp1797700000002 implements MigrationInterface {
    name = 'SalonDealsWhatsapp1797700000002';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "salon_deals" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "salonId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "description" text,
            "price" bigint NOT NULL,
            "currency" character varying NOT NULL DEFAULT 'PKR',
            "active" boolean NOT NULL DEFAULT true,
            "available" boolean NOT NULL DEFAULT true,
            "sortOrder" integer NOT NULL DEFAULT 0,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salon_deals" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_salon_deals_price" CHECK ("price" >= 0),
            CONSTRAINT "FK_salon_deals_salon" FOREIGN KEY ("salonId") REFERENCES "salons"("id") ON DELETE CASCADE
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_salon_deals_salon_active" ON "salon_deals" ("salonId", "active")`,
        );

        await queryRunner.query(`CREATE TABLE "salon_deal_items" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "dealId" uuid NOT NULL,
            "serviceId" uuid NOT NULL,
            "quantity" integer NOT NULL,
            "sortOrder" integer NOT NULL DEFAULT 0,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salon_deal_items" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_salon_deal_items_quantity" CHECK ("quantity" > 0),
            CONSTRAINT "FK_salon_deal_items_deal" FOREIGN KEY ("dealId") REFERENCES "salon_deals"("id") ON DELETE CASCADE,
            CONSTRAINT "FK_salon_deal_items_service" FOREIGN KEY ("serviceId") REFERENCES "salon_services"("id") ON DELETE RESTRICT
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_salon_deal_items_dealId" ON "salon_deal_items" ("dealId")`,
        );

        await queryRunner.query(
            `ALTER TABLE "salon_appointment_items" ADD "dealId" uuid`,
        );
        await queryRunner.query(
            `ALTER TABLE "salon_appointment_items" ADD "quantity" integer NOT NULL DEFAULT 1`,
        );
        await queryRunner.query(
            `ALTER TABLE "salon_appointment_items" ALTER COLUMN "serviceId" DROP NOT NULL`,
        );
        await queryRunner.query(
            `ALTER TABLE "salon_appointment_items" ADD CONSTRAINT "CHK_salon_appointment_items_quantity" CHECK ("quantity" > 0)`,
        );
        await queryRunner.query(
            `ALTER TABLE "salon_appointment_items" ADD CONSTRAINT "FK_salon_appointment_items_deal" FOREIGN KEY ("dealId") REFERENCES "salon_deals"("id") ON DELETE RESTRICT`,
        );

        await queryRunner.query(
            `CREATE TYPE "public"."whatsapp_accounts_status_enum" AS ENUM('PENDING', 'ACTIVE', 'DISCONNECTED', 'ERROR')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."conversations_state_enum" AS ENUM('IDLE', 'BUILDING_CART', 'AWAITING_CLARIFICATION', 'AWAITING_ADDRESS', 'AWAITING_PAYMENT_METHOD', 'AWAITING_CONFIRMATION', 'AWAITING_PAYMENT', 'ORDER_PLACED', 'TRACKING_ORDER', 'HUMAN_HANDOVER')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."messages_direction_enum" AS ENUM('INBOUND', 'OUTBOUND')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."webhook_events_status_enum" AS ENUM('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED', 'QUARANTINED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."outbox_events_status_enum" AS ENUM('PENDING', 'PROCESSING', 'SENT', 'FAILED')`,
        );

        await queryRunner.query(`CREATE TABLE "whatsapp_accounts" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "salonId" uuid NOT NULL,
            "branchId" uuid NOT NULL,
            "wabaId" character varying NOT NULL,
            "phoneNumberId" character varying NOT NULL,
            "displayPhone" character varying NOT NULL,
            "accessTokenCiphertext" text NOT NULL,
            "keyVersion" character varying NOT NULL,
            "tokenExpiresAt" TIMESTAMP WITH TIME ZONE,
            "status" "public"."whatsapp_accounts_status_enum" NOT NULL DEFAULT 'PENDING',
            "lastHealthAt" TIMESTAMP WITH TIME ZONE,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_whatsapp_accounts" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_whatsapp_accounts_phoneNumberId" UNIQUE ("phoneNumberId"),
            CONSTRAINT "FK_whatsapp_accounts_salon" FOREIGN KEY ("salonId") REFERENCES "salons"("id") ON DELETE RESTRICT,
            CONSTRAINT "FK_whatsapp_accounts_branch" FOREIGN KEY ("branchId") REFERENCES "salon_branches"("id") ON DELETE RESTRICT
        )`);
        await queryRunner.query(
            `CREATE UNIQUE INDEX "UQ_whatsapp_accounts_branchId" ON "whatsapp_accounts" ("branchId")`,
        );

        await queryRunner.query(`CREATE TABLE "conversations" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "whatsappAccountId" uuid NOT NULL,
            "customerId" uuid NOT NULL,
            "state" "public"."conversations_state_enum" NOT NULL DEFAULT 'IDLE',
            "version" integer NOT NULL DEFAULT 1,
            "lastInboundAt" TIMESTAMP WITH TIME ZONE,
            "humanOwnerId" uuid,
            "botPaused" boolean NOT NULL DEFAULT false,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_conversations" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_conversations_account_customer" UNIQUE ("whatsappAccountId", "customerId"),
            CONSTRAINT "FK_conversations_whatsapp_account" FOREIGN KEY ("whatsappAccountId") REFERENCES "whatsapp_accounts"("id") ON DELETE RESTRICT,
            CONSTRAINT "FK_conversations_customer" FOREIGN KEY ("customerId") REFERENCES "salon_customers"("id") ON DELETE RESTRICT,
            CONSTRAINT "FK_conversations_human_owner" FOREIGN KEY ("humanOwnerId") REFERENCES "users"("id") ON DELETE SET NULL
        )`);

        await queryRunner.query(`CREATE TABLE "messages" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "conversationId" uuid NOT NULL,
            "whatsappAccountId" uuid NOT NULL,
            "providerMessageId" character varying,
            "direction" "public"."messages_direction_enum" NOT NULL,
            "type" character varying NOT NULL,
            "text" text,
            "mediaId" character varying,
            "mediaKey" character varying,
            "status" character varying NOT NULL,
            "providerTimestamp" TIMESTAMP WITH TIME ZONE,
            "metadata" jsonb NOT NULL DEFAULT '{}',
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_messages" PRIMARY KEY ("id"),
            CONSTRAINT "FK_messages_conversation" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE,
            CONSTRAINT "FK_messages_whatsapp_account" FOREIGN KEY ("whatsappAccountId") REFERENCES "whatsapp_accounts"("id") ON DELETE RESTRICT
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_messages_conversation_created_at" ON "messages" ("conversationId", "createdAt")`,
        );
        await queryRunner.query(
            `CREATE UNIQUE INDEX "UQ_messages_account_provider_message" ON "messages" ("whatsappAccountId", "providerMessageId") WHERE "providerMessageId" IS NOT NULL`,
        );

        await queryRunner.query(`CREATE TABLE "webhook_events" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "source" character varying NOT NULL,
            "dedupeKey" character varying NOT NULL,
            "payload" jsonb NOT NULL,
            "status" "public"."webhook_events_status_enum" NOT NULL DEFAULT 'RECEIVED',
            "attempts" integer NOT NULL DEFAULT 0,
            "receivedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "processedAt" TIMESTAMP WITH TIME ZONE,
            "lastError" text,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_webhook_events" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_webhook_events_dedupeKey" UNIQUE ("dedupeKey")
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_webhook_events_status_received_at" ON "webhook_events" ("status", "receivedAt")`,
        );

        await queryRunner.query(`CREATE TABLE "outbox_events" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "eventType" character varying NOT NULL,
            "aggregateId" uuid NOT NULL,
            "dedupeKey" character varying NOT NULL,
            "payload" jsonb NOT NULL,
            "status" "public"."outbox_events_status_enum" NOT NULL DEFAULT 'PENDING',
            "attempts" integer NOT NULL DEFAULT 0,
            "nextAttemptAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "sentAt" TIMESTAMP WITH TIME ZONE,
            "lastError" text,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_outbox_events" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_outbox_events_dedupeKey" UNIQUE ("dedupeKey")
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_outbox_events_status_next_attempt" ON "outbox_events" ("status", "nextAttemptAt")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "outbox_events"`);
        await queryRunner.query(`DROP TABLE "webhook_events"`);
        await queryRunner.query(`DROP TABLE "messages"`);
        await queryRunner.query(`DROP TABLE "conversations"`);
        await queryRunner.query(`DROP TABLE "whatsapp_accounts"`);
        await queryRunner.query(`DROP TYPE "public"."outbox_events_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."webhook_events_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."messages_direction_enum"`);
        await queryRunner.query(`DROP TYPE "public"."conversations_state_enum"`);
        await queryRunner.query(`DROP TYPE "public"."whatsapp_accounts_status_enum"`);
        await queryRunner.query(
            `ALTER TABLE "salon_appointment_items" DROP CONSTRAINT "FK_salon_appointment_items_deal"`,
        );
        await queryRunner.query(
            `ALTER TABLE "salon_appointment_items" DROP CONSTRAINT "CHK_salon_appointment_items_quantity"`,
        );
        await queryRunner.query(`ALTER TABLE "salon_appointment_items" DROP COLUMN "quantity"`);
        await queryRunner.query(`ALTER TABLE "salon_appointment_items" DROP COLUMN "dealId"`);
        await queryRunner.query(`DROP TABLE "salon_deal_items"`);
        await queryRunner.query(`DROP TABLE "salon_deals"`);
    }
}
