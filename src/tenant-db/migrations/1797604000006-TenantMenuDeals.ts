import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantMenuDeals1797604000006 implements MigrationInterface {
    name = 'TenantMenuDeals1797604000006';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "deals" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "description" text,
            "price" bigint NOT NULL,
            "currency" character varying NOT NULL DEFAULT 'PKR',
            "imageKey" character varying,
            "active" boolean NOT NULL DEFAULT true,
            "available" boolean NOT NULL DEFAULT true,
            "startsAt" TIMESTAMP WITH TIME ZONE,
            "endsAt" TIMESTAMP WITH TIME ZONE,
            "sortOrder" integer NOT NULL DEFAULT 0,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_deals" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_deals_price" CHECK ("price" >= 0),
            CONSTRAINT "CHK_deals_window" CHECK ("endsAt" IS NULL OR "startsAt" IS NULL OR "endsAt" > "startsAt"),
            CONSTRAINT "FK_deals_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_deals_restaurant_active" ON "deals" ("restaurantId", "active")`,
        );

        await queryRunner.query(`CREATE TABLE "deal_items" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "dealId" uuid NOT NULL,
            "menuItemId" uuid NOT NULL,
            "variantId" uuid,
            "quantity" integer NOT NULL,
            "sortOrder" integer NOT NULL DEFAULT 0,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_deal_items" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_deal_items_quantity" CHECK ("quantity" > 0),
            CONSTRAINT "FK_deal_items_deal" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_deal_items_menu_item" FOREIGN KEY ("menuItemId") REFERENCES "menu_items"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
            CONSTRAINT "FK_deal_items_variant" FOREIGN KEY ("variantId") REFERENCES "item_variants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_deal_items_dealId" ON "deal_items" ("dealId")`,
        );
        await queryRunner.query(
            `CREATE UNIQUE INDEX "UQ_deal_items_component" ON "deal_items" ("dealId", "menuItemId", COALESCE("variantId", '00000000-0000-0000-0000-000000000000'::uuid))`,
        );

        await queryRunner.query(`ALTER TABLE "order_items" ADD "dealId" uuid`);
        await queryRunner.query(`ALTER TABLE "order_items" ADD "detailSnapshot" text`);
        await queryRunner.query(
            `ALTER TABLE "order_items" ADD CONSTRAINT "FK_order_items_deal" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_order_items_dealId" ON "order_items" ("dealId")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_order_items_dealId"`);
        await queryRunner.query(
            `ALTER TABLE "order_items" DROP CONSTRAINT "FK_order_items_deal"`,
        );
        await queryRunner.query(`ALTER TABLE "order_items" DROP COLUMN "detailSnapshot"`);
        await queryRunner.query(`ALTER TABLE "order_items" DROP COLUMN "dealId"`);
        await queryRunner.query(`DROP TABLE "deal_items"`);
        await queryRunner.query(`DROP TABLE "deals"`);
    }
}
