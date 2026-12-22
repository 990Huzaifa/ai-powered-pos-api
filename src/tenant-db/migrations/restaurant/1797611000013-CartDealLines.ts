import { MigrationInterface, QueryRunner } from 'typeorm';

export class CartDealLines1797611000013 implements MigrationInterface {
    name = 'CartDealLines1797611000013';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "cart_items" ALTER COLUMN "menuItemId" DROP NOT NULL`,
        );
        await queryRunner.query(`ALTER TABLE "cart_items" ADD "dealId" uuid`);
        await queryRunner.query(
            `ALTER TABLE "cart_items" ADD CONSTRAINT "FK_cart_items_deal" FOREIGN KEY ("dealId") REFERENCES "deals"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_cart_items_dealId" ON "cart_items" ("dealId")`,
        );
        await queryRunner.query(
            `ALTER TABLE "cart_items" ADD CONSTRAINT "CHK_cart_items_item_or_deal" CHECK (("menuItemId" IS NOT NULL AND "dealId" IS NULL) OR ("menuItemId" IS NULL AND "dealId" IS NOT NULL))`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "cart_items" DROP CONSTRAINT "CHK_cart_items_item_or_deal"`,
        );
        await queryRunner.query(`DROP INDEX "public"."IDX_cart_items_dealId"`);
        await queryRunner.query(
            `ALTER TABLE "cart_items" DROP CONSTRAINT "FK_cart_items_deal"`,
        );
        await queryRunner.query(`ALTER TABLE "cart_items" DROP COLUMN "dealId"`);
        await queryRunner.query(
            `DELETE FROM "cart_items" WHERE "menuItemId" IS NULL`,
        );
        await queryRunner.query(
            `ALTER TABLE "cart_items" ALTER COLUMN "menuItemId" SET NOT NULL`,
        );
    }
}
