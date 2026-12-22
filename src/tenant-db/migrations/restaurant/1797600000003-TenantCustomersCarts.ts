import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantCustomersCarts1797600000003 implements MigrationInterface {
    name = 'TenantCustomersCarts1797600000003';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."conversations_state_enum" AS ENUM('IDLE', 'BUILDING_CART', 'AWAITING_CLARIFICATION', 'AWAITING_ADDRESS', 'AWAITING_PAYMENT_METHOD', 'AWAITING_CONFIRMATION', 'AWAITING_PAYMENT', 'ORDER_PLACED', 'TRACKING_ORDER', 'HUMAN_HANDOVER')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."messages_direction_enum" AS ENUM('INBOUND', 'OUTBOUND')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."carts_status_enum" AS ENUM('ACTIVE', 'CONFIRMED', 'CONVERTED', 'EXPIRED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."payment_method_enum" AS ENUM('COD', 'ONLINE')`,
        );

        await queryRunner.query(`CREATE TABLE "customers" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "waId" character varying NOT NULL,
            "phone" character varying,
            "displayName" character varying,
            "lastSeenAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_customers" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_customers_restaurant_wa" UNIQUE ("restaurantId", "waId"),
            CONSTRAINT "FK_customers_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        )`);

        await queryRunner.query(`CREATE TABLE "customer_addresses" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "customerId" uuid NOT NULL,
            "label" character varying,
            "address" text NOT NULL,
            "landmark" character varying,
            "latitude" numeric(9,6),
            "longitude" numeric(9,6),
            "consentAt" TIMESTAMP WITH TIME ZONE,
            "active" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_customer_addresses" PRIMARY KEY ("id"),
            CONSTRAINT "FK_customer_addresses_customer" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_customer_addresses_customerId" ON "customer_addresses" ("customerId")`,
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
            CONSTRAINT "FK_conversations_whatsapp_account" FOREIGN KEY ("whatsappAccountId") REFERENCES "whatsapp_accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_conversations_customer" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_conversations_human_owner" FOREIGN KEY ("humanOwnerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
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
            CONSTRAINT "FK_messages_conversation" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_messages_whatsapp_account" FOREIGN KEY ("whatsappAccountId") REFERENCES "whatsapp_accounts"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_messages_conversation_created_at" ON "messages" ("conversationId", "createdAt")`,
        );
        await queryRunner.query(
            `CREATE UNIQUE INDEX "UQ_messages_account_provider_message" ON "messages" ("whatsappAccountId", "providerMessageId") WHERE "providerMessageId" IS NOT NULL`,
        );

        await queryRunner.query(`CREATE TABLE "delivery_zones" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "fee" bigint NOT NULL,
            "minimumOrder" bigint NOT NULL,
            "etaMinutes" integer NOT NULL,
            "rules" jsonb NOT NULL DEFAULT '{}',
            "active" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_delivery_zones" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_delivery_zones_amounts" CHECK ("fee" >= 0 AND "minimumOrder" >= 0 AND "etaMinutes" > 0),
            CONSTRAINT "FK_delivery_zones_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_delivery_zones_restaurantId" ON "delivery_zones" ("restaurantId")`,
        );

        await queryRunner.query(`CREATE TABLE "carts" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "conversationId" uuid NOT NULL,
            "restaurantId" uuid NOT NULL,
            "status" "public"."carts_status_enum" NOT NULL DEFAULT 'ACTIVE',
            "version" integer NOT NULL DEFAULT 1,
            "expiresAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "addressSnapshot" jsonb,
            "deliveryZoneId" uuid,
            "paymentMethod" "public"."payment_method_enum",
            "subtotal" bigint NOT NULL DEFAULT 0,
            "discount" bigint NOT NULL DEFAULT 0,
            "tax" bigint NOT NULL DEFAULT 0,
            "deliveryFee" bigint NOT NULL DEFAULT 0,
            "total" bigint NOT NULL DEFAULT 0,
            "confirmedVersion" integer,
            "confirmedAt" TIMESTAMP WITH TIME ZONE,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_carts" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_carts_amounts" CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "tax" >= 0 AND "deliveryFee" >= 0 AND "total" >= 0),
            CONSTRAINT "FK_carts_conversation" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_carts_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_carts_delivery_zone" FOREIGN KEY ("deliveryZoneId") REFERENCES "delivery_zones"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE UNIQUE INDEX "UQ_carts_one_open_per_conversation" ON "carts" ("conversationId") WHERE "status" IN ('ACTIVE', 'CONFIRMED')`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_carts_restaurantId" ON "carts" ("restaurantId")`,
        );

        await queryRunner.query(`CREATE TABLE "cart_items" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "cartId" uuid NOT NULL,
            "menuItemId" uuid NOT NULL,
            "variantId" uuid,
            "quantity" integer NOT NULL,
            "unitPrice" bigint NOT NULL,
            "instructions" text,
            "itemSnapshot" jsonb NOT NULL DEFAULT '{}',
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_cart_items" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_cart_items_quantity_price" CHECK ("quantity" > 0 AND "unitPrice" >= 0),
            CONSTRAINT "FK_cart_items_cart" FOREIGN KEY ("cartId") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_cart_items_menu_item" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_cart_items_variant" FOREIGN KEY ("variantId") REFERENCES "item_variants"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_cart_items_cartId" ON "cart_items" ("cartId")`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_cart_items_menuItemId" ON "cart_items" ("menuItemId")`,
        );

        await queryRunner.query(`CREATE TABLE "cart_item_modifiers" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "cartItemId" uuid NOT NULL,
            "modifierId" uuid NOT NULL,
            "quantity" integer NOT NULL,
            "unitPrice" bigint NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_cart_item_modifiers" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_cart_item_modifiers_quantity_price" CHECK ("quantity" > 0 AND "unitPrice" >= 0),
            CONSTRAINT "FK_cart_item_modifiers_cart_item" FOREIGN KEY ("cartItemId") REFERENCES "cart_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_cart_item_modifiers_modifier" FOREIGN KEY ("modifierId") REFERENCES "modifiers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_cart_item_modifiers_cartItemId" ON "cart_item_modifiers" ("cartItemId")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "cart_item_modifiers"`);
        await queryRunner.query(`DROP TABLE "cart_items"`);
        await queryRunner.query(`DROP TABLE "carts"`);
        await queryRunner.query(`DROP TABLE "delivery_zones"`);
        await queryRunner.query(`DROP TABLE "messages"`);
        await queryRunner.query(`DROP TABLE "conversations"`);
        await queryRunner.query(`DROP TABLE "customer_addresses"`);
        await queryRunner.query(`DROP TABLE "customers"`);
        await queryRunner.query(`DROP TYPE "public"."payment_method_enum"`);
        await queryRunner.query(`DROP TYPE "public"."carts_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."messages_direction_enum"`);
        await queryRunner.query(`DROP TYPE "public"."conversations_state_enum"`);
    }
}
