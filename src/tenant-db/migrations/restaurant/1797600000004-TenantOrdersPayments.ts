import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantOrdersPayments1797600000004 implements MigrationInterface {
    name = 'TenantOrdersPayments1797600000004';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."orders_status_enum" AS ENUM('PENDING_PAYMENT', 'PLACED', 'ACCEPTED', 'REJECTED', 'PREPARING', 'READY_FOR_DISPATCH', 'OUT_FOR_DELIVERY', 'DELIVERED', 'DELIVERY_FAILED', 'CANCELLED', 'EXPIRED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."payment_status_enum" AS ENUM('UNPAID', 'PENDING', 'PAID', 'FAILED', 'EXPIRED', 'PARTIALLY_REFUNDED', 'REFUNDED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."actor_type_enum" AS ENUM('CUSTOMER', 'STAFF', 'SYSTEM', 'BOT')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."delivery_records_status_enum" AS ENUM('PENDING', 'DISPATCHED', 'DELIVERED', 'FAILED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."merchant_accounts_status_enum" AS ENUM('PENDING', 'ACTIVE', 'DISABLED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."refunds_status_enum" AS ENUM('PENDING', 'SUCCEEDED', 'FAILED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."webhook_events_status_enum" AS ENUM('RECEIVED', 'PROCESSING', 'PROCESSED', 'FAILED', 'QUARANTINED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."outbox_events_status_enum" AS ENUM('PENDING', 'PROCESSING', 'SENT', 'FAILED')`,
        );

        await queryRunner.query(`CREATE TABLE "order_counters" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "nextNumber" bigint NOT NULL DEFAULT 1,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_order_counters" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_order_counters_restaurant" UNIQUE ("restaurantId"),
            CONSTRAINT "FK_order_counters_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);

        await queryRunner.query(`CREATE TABLE "orders" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "customerId" uuid NOT NULL,
            "cartId" uuid NOT NULL,
            "orderNumber" character varying NOT NULL,
            "status" "public"."orders_status_enum" NOT NULL,
            "version" integer NOT NULL DEFAULT 1,
            "currency" character varying NOT NULL DEFAULT 'PKR',
            "subtotal" bigint NOT NULL,
            "discount" bigint NOT NULL,
            "tax" bigint NOT NULL,
            "deliveryFee" bigint NOT NULL,
            "total" bigint NOT NULL,
            "paymentMethod" "public"."payment_method_enum" NOT NULL,
            "paymentStatus" "public"."payment_status_enum" NOT NULL,
            "addressSnapshot" jsonb NOT NULL,
            "deliveryZoneId" uuid,
            "customerConfirmedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "estimatedDeliveryAt" TIMESTAMP WITH TIME ZONE,
            "acceptedAt" TIMESTAMP WITH TIME ZONE,
            "cancellationReason" text,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_orders" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_orders_orderNumber" UNIQUE ("orderNumber"),
            CONSTRAINT "UQ_orders_cart" UNIQUE ("cartId"),
            CONSTRAINT "CHK_orders_total" CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "tax" >= 0 AND "deliveryFee" >= 0 AND "total" >= 0 AND "total" = "subtotal" - "discount" + "tax" + "deliveryFee"),
            CONSTRAINT "FK_orders_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_orders_customer" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_orders_cart" FOREIGN KEY ("cartId") REFERENCES "carts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_orders_delivery_zone" FOREIGN KEY ("deliveryZoneId") REFERENCES "delivery_zones"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_orders_status_created_at" ON "orders" ("status", "createdAt" DESC)`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_orders_customer_created_at" ON "orders" ("customerId", "createdAt" DESC)`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_orders_restaurantId" ON "orders" ("restaurantId")`,
        );

        await queryRunner.query(`CREATE TABLE "order_items" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "orderId" uuid NOT NULL,
            "menuItemId" uuid,
            "variantId" uuid,
            "nameSnapshot" character varying NOT NULL,
            "variantSnapshot" character varying,
            "quantity" integer NOT NULL,
            "unitPrice" bigint NOT NULL,
            "lineTotal" bigint NOT NULL,
            "instructions" text,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_order_items" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_order_items_quantity_price" CHECK ("quantity" > 0 AND "unitPrice" >= 0 AND "lineTotal" >= 0),
            CONSTRAINT "FK_order_items_order" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_order_items_menu_item" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE SET NULL ON UPDATE NO ACTION,
            CONSTRAINT "FK_order_items_variant" FOREIGN KEY ("variantId") REFERENCES "item_variants"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_order_items_orderId" ON "order_items" ("orderId")`,
        );

        await queryRunner.query(`CREATE TABLE "order_item_modifiers" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "orderItemId" uuid NOT NULL,
            "modifierId" uuid,
            "nameSnapshot" character varying NOT NULL,
            "quantity" integer NOT NULL,
            "unitPrice" bigint NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_order_item_modifiers" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_order_item_modifiers_quantity_price" CHECK ("quantity" > 0 AND "unitPrice" >= 0),
            CONSTRAINT "FK_order_item_modifiers_order_item" FOREIGN KEY ("orderItemId") REFERENCES "order_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_order_item_modifiers_modifier" FOREIGN KEY ("modifierId") REFERENCES "modifiers"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_order_item_modifiers_orderItemId" ON "order_item_modifiers" ("orderItemId")`,
        );

        await queryRunner.query(`CREATE TABLE "order_status_history" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "orderId" uuid NOT NULL,
            "fromStatus" "public"."orders_status_enum",
            "toStatus" "public"."orders_status_enum" NOT NULL,
            "actorType" "public"."actor_type_enum" NOT NULL,
            "actorId" character varying,
            "reason" text,
            "eventId" uuid,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_order_status_history" PRIMARY KEY ("id"),
            CONSTRAINT "FK_order_status_history_order" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_order_status_history_orderId" ON "order_status_history" ("orderId")`,
        );

        await queryRunner.query(`CREATE TABLE "delivery_records" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "orderId" uuid NOT NULL,
            "status" "public"."delivery_records_status_enum" NOT NULL DEFAULT 'PENDING',
            "riderName" character varying,
            "riderPhone" character varying,
            "dispatchedAt" TIMESTAMP WITH TIME ZONE,
            "deliveredAt" TIMESTAMP WITH TIME ZONE,
            "failureReason" text,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_delivery_records" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_delivery_records_order" UNIQUE ("orderId"),
            CONSTRAINT "FK_delivery_records_order" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);

        await queryRunner.query(`CREATE TABLE "merchant_accounts" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "provider" character varying NOT NULL,
            "merchantRef" character varying NOT NULL,
            "credentialsCiphertext" text NOT NULL,
            "keyVersion" character varying NOT NULL,
            "status" "public"."merchant_accounts_status_enum" NOT NULL DEFAULT 'PENDING',
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_merchant_accounts" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_merchant_accounts_restaurant_provider" UNIQUE ("restaurantId", "provider"),
            CONSTRAINT "FK_merchant_accounts_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);

        await queryRunner.query(`CREATE TABLE "payments" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "orderId" uuid NOT NULL,
            "merchantAccountId" uuid,
            "method" "public"."payment_method_enum" NOT NULL,
            "provider" character varying,
            "providerReference" character varying,
            "idempotencyKey" character varying NOT NULL,
            "amount" bigint NOT NULL,
            "currency" character varying NOT NULL DEFAULT 'PKR',
            "status" "public"."payment_status_enum" NOT NULL,
            "checkoutUrl" text,
            "expiresAt" TIMESTAMP WITH TIME ZONE,
            "paidAt" TIMESTAMP WITH TIME ZONE,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_payments" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_payments_idempotencyKey" UNIQUE ("idempotencyKey"),
            CONSTRAINT "CHK_payments_amount" CHECK ("amount" >= 0),
            CONSTRAINT "FK_payments_order" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_payments_merchant_account" FOREIGN KEY ("merchantAccountId") REFERENCES "merchant_accounts"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_payments_order_status" ON "payments" ("orderId", "status")`,
        );
        await queryRunner.query(
            `CREATE UNIQUE INDEX "UQ_payments_provider_reference" ON "payments" ("merchantAccountId", "provider", "providerReference") WHERE "providerReference" IS NOT NULL AND "merchantAccountId" IS NOT NULL`,
        );
        await queryRunner.query(
            `CREATE UNIQUE INDEX "UQ_payments_one_settled_per_order" ON "payments" ("orderId") WHERE "status" = 'PAID'`,
        );

        await queryRunner.query(`CREATE TABLE "payment_events" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "paymentId" uuid,
            "provider" character varying NOT NULL,
            "merchantRef" character varying NOT NULL,
            "providerEventId" character varying NOT NULL,
            "payload" jsonb NOT NULL,
            "status" character varying NOT NULL,
            "receivedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_payment_events" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_payment_events_provider_event" UNIQUE ("provider", "merchantRef", "providerEventId"),
            CONSTRAINT "FK_payment_events_payment" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_payment_events_paymentId" ON "payment_events" ("paymentId")`,
        );

        await queryRunner.query(`CREATE TABLE "refunds" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "paymentId" uuid NOT NULL,
            "amount" bigint NOT NULL,
            "reason" text NOT NULL,
            "status" "public"."refunds_status_enum" NOT NULL,
            "providerRef" character varying,
            "idempotencyKey" character varying NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_refunds" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_refunds_idempotencyKey" UNIQUE ("idempotencyKey"),
            CONSTRAINT "CHK_refunds_amount" CHECK ("amount" >= 0),
            CONSTRAINT "FK_refunds_payment" FOREIGN KEY ("paymentId") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_refunds_paymentId" ON "refunds" ("paymentId")`,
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
        await queryRunner.query(`DROP TABLE "refunds"`);
        await queryRunner.query(`DROP TABLE "payment_events"`);
        await queryRunner.query(`DROP TABLE "payments"`);
        await queryRunner.query(`DROP TABLE "merchant_accounts"`);
        await queryRunner.query(`DROP TABLE "delivery_records"`);
        await queryRunner.query(`DROP TABLE "order_status_history"`);
        await queryRunner.query(`DROP TABLE "order_item_modifiers"`);
        await queryRunner.query(`DROP TABLE "order_items"`);
        await queryRunner.query(`DROP TABLE "orders"`);
        await queryRunner.query(`DROP TABLE "order_counters"`);
        await queryRunner.query(`DROP TYPE "public"."outbox_events_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."webhook_events_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."refunds_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."merchant_accounts_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."delivery_records_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."actor_type_enum"`);
        await queryRunner.query(`DROP TYPE "public"."payment_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."orders_status_enum"`);
    }
}
