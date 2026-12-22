import { MigrationInterface, QueryRunner } from 'typeorm';

export class FbrSalesTax1797615000017 implements MigrationInterface {
    name = 'FbrSalesTax1797615000017';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."fbr_environment_enum" AS ENUM('SANDBOX', 'PRODUCTION')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."fbr_tax_mode_enum" AS ENUM('RESTAURANT', 'ITEM')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."fbr_invoice_kind_enum" AS ENUM('SALE', 'DEBIT_NOTE')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."fbr_invoice_status_enum" AS ENUM('PENDING', 'POSTED', 'FAILED', 'OFFLINE')`,
        );

        await queryRunner.query(`ALTER TABLE "menu_items" ADD "hsCode" character varying`);
        await queryRunner.query(`ALTER TABLE "menu_items" ADD "uom" character varying`);
        await queryRunner.query(`ALTER TABLE "menu_items" ADD "saleType" character varying`);
        await queryRunner.query(`ALTER TABLE "menu_items" ADD "taxRate" character varying`);
        await queryRunner.query(`ALTER TABLE "menu_items" ADD "sroScheduleNo" character varying`);
        await queryRunner.query(`ALTER TABLE "menu_items" ADD "sroItemSerialNo" character varying`);
        await queryRunner.query(`ALTER TABLE "orders" ADD "tenderType" character varying(16)`);

        await queryRunner.query(`
            CREATE TABLE "fbr_settings" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "live" boolean NOT NULL DEFAULT false,
                "sellerNtnCnic" character varying(13),
                "sellerBusinessName" character varying,
                "sellerProvince" character varying,
                "sellerAddress" text,
                "strn" character varying,
                "environment" "public"."fbr_environment_enum" NOT NULL DEFAULT 'SANDBOX',
                "sandboxTokenEnc" text,
                "productionTokenEnc" text,
                "businessActivity" character varying NOT NULL DEFAULT 'Service Provider',
                "sector" character varying NOT NULL DEFAULT 'Services',
                "sandboxScenarioId" character varying NOT NULL DEFAULT 'SN019',
                "taxMode" "public"."fbr_tax_mode_enum" NOT NULL DEFAULT 'RESTAURANT',
                "cashRate" character varying NOT NULL DEFAULT '15%',
                "cardRate" character varying NOT NULL DEFAULT '5%',
                "furtherTaxBps" integer NOT NULL DEFAULT 0,
                "pricesIncludeTax" boolean NOT NULL DEFAULT false,
                "defaultHsCode" character varying NOT NULL DEFAULT '9801.2000',
                "defaultUom" character varying NOT NULL DEFAULT 'Numbers, pieces, units',
                "defaultSaleType" character varying NOT NULL DEFAULT 'Services',
                "defaultSroScheduleNo" character varying,
                "defaultSroItemSerialNo" character varying,
                "softwareRegNo" character varying,
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "restaurantId" uuid,
                CONSTRAINT "UQ_fbr_settings_restaurant" UNIQUE ("restaurantId"),
                CONSTRAINT "PK_fbr_settings" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(`
            ALTER TABLE "fbr_settings"
            ADD CONSTRAINT "FK_fbr_settings_restaurant"
            FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            CREATE TABLE "fbr_invoices" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "kind" "public"."fbr_invoice_kind_enum" NOT NULL DEFAULT 'SALE',
                "status" "public"."fbr_invoice_status_enum" NOT NULL DEFAULT 'PENDING',
                "scenarioId" character varying,
                "fbrInvoiceNumber" character varying,
                "invoiceRefNo" character varying,
                "reason" text,
                "qrDataUrl" text,
                "requestPayload" jsonb,
                "responsePayload" jsonb,
                "error" text,
                "attempts" integer NOT NULL DEFAULT 0,
                "postedAt" TIMESTAMP WITH TIME ZONE,
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "restaurantId" uuid,
                "orderId" uuid,
                CONSTRAINT "PK_fbr_invoices" PRIMARY KEY ("id")
            )
        `);
        await queryRunner.query(
            `CREATE INDEX "IDX_fbr_invoices_order_kind" ON "fbr_invoices" ("orderId", "kind")`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_fbr_invoices_status_created" ON "fbr_invoices" ("status", "createdAt")`,
        );
        await queryRunner.query(`
            ALTER TABLE "fbr_invoices"
            ADD CONSTRAINT "FK_fbr_invoices_restaurant"
            FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id")
            ON DELETE RESTRICT ON UPDATE NO ACTION
        `);
        await queryRunner.query(`
            ALTER TABLE "fbr_invoices"
            ADD CONSTRAINT "FK_fbr_invoices_order"
            FOREIGN KEY ("orderId") REFERENCES "orders"("id")
            ON DELETE CASCADE ON UPDATE NO ACTION
        `);

        await queryRunner.query(`
            INSERT INTO "permissions" ("id", "code", "name", "isActive", "createdAt", "updatedAt")
            SELECT gen_random_uuid(), 'FBR_READ', 'View FBR sales tax', true, now(), now()
            WHERE NOT EXISTS (SELECT 1 FROM "permissions" WHERE "code" = 'FBR_READ')
        `);
        await queryRunner.query(`
            INSERT INTO "permissions" ("id", "code", "name", "isActive", "createdAt", "updatedAt")
            SELECT gen_random_uuid(), 'FBR_MANAGE', 'Manage FBR sales tax', true, now(), now()
            WHERE NOT EXISTS (SELECT 1 FROM "permissions" WHERE "code" = 'FBR_MANAGE')
        `);
        await queryRunner.query(`
            INSERT INTO "role_permissions" ("roleId", "permissionId")
            SELECT r."id", p."id"
            FROM "roles" r
            CROSS JOIN "permissions" p
            WHERE r."code" IN ('SUPER_ADMIN', 'OWNER', 'MANAGER')
              AND p."code" IN ('FBR_READ', 'FBR_MANAGE')
              AND NOT EXISTS (
                  SELECT 1 FROM "role_permissions" rp
                  WHERE rp."roleId" = r."id" AND rp."permissionId" = p."id"
              )
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DELETE FROM "role_permissions"
            WHERE "permissionId" IN (
                SELECT "id" FROM "permissions" WHERE "code" IN ('FBR_READ', 'FBR_MANAGE')
            )
        `);
        await queryRunner.query(`DELETE FROM "permissions" WHERE "code" IN ('FBR_READ', 'FBR_MANAGE')`);
        await queryRunner.query(`ALTER TABLE "fbr_invoices" DROP CONSTRAINT "FK_fbr_invoices_order"`);
        await queryRunner.query(`ALTER TABLE "fbr_invoices" DROP CONSTRAINT "FK_fbr_invoices_restaurant"`);
        await queryRunner.query(`DROP TABLE "fbr_invoices"`);
        await queryRunner.query(`ALTER TABLE "fbr_settings" DROP CONSTRAINT "FK_fbr_settings_restaurant"`);
        await queryRunner.query(`DROP TABLE "fbr_settings"`);
        await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "tenderType"`);
        await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN "sroItemSerialNo"`);
        await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN "sroScheduleNo"`);
        await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN "taxRate"`);
        await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN "saleType"`);
        await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN "uom"`);
        await queryRunner.query(`ALTER TABLE "menu_items" DROP COLUMN "hsCode"`);
        await queryRunner.query(`DROP TYPE "public"."fbr_invoice_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."fbr_invoice_kind_enum"`);
        await queryRunner.query(`DROP TYPE "public"."fbr_tax_mode_enum"`);
        await queryRunner.query(`DROP TYPE "public"."fbr_environment_enum"`);
    }
}
