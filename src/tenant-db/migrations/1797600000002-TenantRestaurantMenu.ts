import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantRestaurantMenu1797600000002 implements MigrationInterface {
    name = 'TenantRestaurantMenu1797600000002';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."restaurants_status_enum" AS ENUM('ACTIVE', 'SUSPENDED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."whatsapp_accounts_status_enum" AS ENUM('PENDING', 'ACTIVE', 'DISCONNECTED', 'ERROR')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."whatsapp_templates_status_enum" AS ENUM('PENDING', 'APPROVED', 'REJECTED', 'PAUSED')`,
        );

        await queryRunner.query(`CREATE TABLE "restaurants" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "name" character varying NOT NULL,
            "slug" character varying NOT NULL,
            "address" text NOT NULL,
            "contactPhone" character varying,
            "status" "public"."restaurants_status_enum" NOT NULL DEFAULT 'ACTIVE',
            "settings" jsonb NOT NULL DEFAULT '{}',
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_restaurants" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_restaurants_slug" UNIQUE ("slug")
        )`);

        await queryRunner.query(`CREATE TABLE "restaurant_hours" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "weekday" integer NOT NULL,
            "opensAt" time NOT NULL,
            "closesAt" time NOT NULL,
            "isClosed" boolean NOT NULL DEFAULT false,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_restaurant_hours" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_restaurant_hours_weekday" CHECK ("weekday" >= 0 AND "weekday" <= 6),
            CONSTRAINT "FK_restaurant_hours_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_restaurant_hours_restaurantId" ON "restaurant_hours" ("restaurantId")`,
        );

        await queryRunner.query(`CREATE TABLE "whatsapp_accounts" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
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
            CONSTRAINT "FK_whatsapp_accounts_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_whatsapp_accounts_restaurantId" ON "whatsapp_accounts" ("restaurantId")`,
        );

        await queryRunner.query(`CREATE TABLE "whatsapp_templates" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "whatsappAccountId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "language" character varying NOT NULL,
            "category" character varying NOT NULL,
            "status" "public"."whatsapp_templates_status_enum" NOT NULL DEFAULT 'PENDING',
            "components" jsonb NOT NULL DEFAULT '{}',
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_whatsapp_templates" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_whatsapp_templates_account_name_language" UNIQUE ("whatsappAccountId", "name", "language"),
            CONSTRAINT "FK_whatsapp_templates_account" FOREIGN KEY ("whatsappAccountId") REFERENCES "whatsapp_accounts"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);

        await queryRunner.query(`CREATE TABLE "vendor_contacts" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "userId" uuid,
            "phone" character varying NOT NULL,
            "optInAt" TIMESTAMP WITH TIME ZONE,
            "active" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_vendor_contacts" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_vendor_contacts_restaurant_phone" UNIQUE ("restaurantId", "phone"),
            CONSTRAINT "FK_vendor_contacts_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_vendor_contacts_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE NO ACTION
        )`);

        await queryRunner.query(`CREATE TABLE "menu_categories" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "sortOrder" integer NOT NULL DEFAULT 0,
            "active" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_menu_categories" PRIMARY KEY ("id"),
            CONSTRAINT "FK_menu_categories_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_menu_categories_restaurantId" ON "menu_categories" ("restaurantId")`,
        );

        await queryRunner.query(`CREATE TABLE "menu_items" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "categoryId" uuid NOT NULL,
            "sku" character varying,
            "name" character varying NOT NULL,
            "description" text,
            "basePrice" bigint NOT NULL,
            "currency" character varying NOT NULL DEFAULT 'PKR',
            "imageKey" character varying,
            "active" boolean NOT NULL DEFAULT true,
            "available" boolean NOT NULL DEFAULT true,
            "version" integer NOT NULL DEFAULT 1,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_menu_items" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_menu_items_base_price" CHECK ("basePrice" >= 0),
            CONSTRAINT "FK_menu_items_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_menu_items_category" FOREIGN KEY ("categoryId") REFERENCES "menu_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_menu_items_restaurant_available" ON "menu_items" ("restaurantId", "available")`,
        );
        await queryRunner.query(
            `CREATE UNIQUE INDEX "UQ_menu_items_restaurant_sku" ON "menu_items" ("restaurantId", "sku") WHERE "sku" IS NOT NULL`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_menu_items_categoryId" ON "menu_items" ("categoryId")`,
        );

        await queryRunner.query(`CREATE TABLE "item_variants" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "menuItemId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "price" bigint NOT NULL,
            "available" boolean NOT NULL DEFAULT true,
            "sortOrder" integer NOT NULL DEFAULT 0,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_item_variants" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_item_variants_item_name" UNIQUE ("menuItemId", "name"),
            CONSTRAINT "CHK_item_variants_price" CHECK ("price" >= 0),
            CONSTRAINT "FK_item_variants_menu_item" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);

        await queryRunner.query(`CREATE TABLE "menu_item_aliases" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "menuItemId" uuid NOT NULL,
            "alias" character varying NOT NULL,
            "normalizedAlias" character varying NOT NULL,
            "language" character varying,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_menu_item_aliases" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_menu_item_aliases_item_normalized" UNIQUE ("menuItemId", "normalizedAlias"),
            CONSTRAINT "FK_menu_item_aliases_menu_item" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);

        await queryRunner.query(`CREATE TABLE "modifier_groups" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "minSelect" integer NOT NULL,
            "maxSelect" integer NOT NULL,
            "active" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_modifier_groups" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_modifier_groups_select" CHECK ("minSelect" >= 0 AND "maxSelect" >= "minSelect"),
            CONSTRAINT "FK_modifier_groups_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_modifier_groups_restaurantId" ON "modifier_groups" ("restaurantId")`,
        );

        await queryRunner.query(`CREATE TABLE "modifiers" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "groupId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "extraPrice" bigint NOT NULL,
            "available" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_modifiers" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_modifiers_extra_price" CHECK ("extraPrice" >= 0),
            CONSTRAINT "FK_modifiers_group" FOREIGN KEY ("groupId") REFERENCES "modifier_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_modifiers_groupId" ON "modifiers" ("groupId")`,
        );

        await queryRunner.query(`CREATE TABLE "menu_item_modifier_groups" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "menuItemId" uuid NOT NULL,
            "groupId" uuid NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_menu_item_modifier_groups" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_menu_item_modifier_groups_item_group" UNIQUE ("menuItemId", "groupId"),
            CONSTRAINT "FK_menu_item_modifier_groups_item" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_menu_item_modifier_groups_group" FOREIGN KEY ("groupId") REFERENCES "modifier_groups"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "menu_item_modifier_groups"`);
        await queryRunner.query(`DROP TABLE "modifiers"`);
        await queryRunner.query(`DROP TABLE "modifier_groups"`);
        await queryRunner.query(`DROP TABLE "menu_item_aliases"`);
        await queryRunner.query(`DROP TABLE "item_variants"`);
        await queryRunner.query(`DROP TABLE "menu_items"`);
        await queryRunner.query(`DROP TABLE "menu_categories"`);
        await queryRunner.query(`DROP TABLE "vendor_contacts"`);
        await queryRunner.query(`DROP TABLE "whatsapp_templates"`);
        await queryRunner.query(`DROP TABLE "whatsapp_accounts"`);
        await queryRunner.query(`DROP TABLE "restaurant_hours"`);
        await queryRunner.query(`DROP TABLE "restaurants"`);
        await queryRunner.query(`DROP TYPE "public"."whatsapp_templates_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."whatsapp_accounts_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."restaurants_status_enum"`);
    }
}
