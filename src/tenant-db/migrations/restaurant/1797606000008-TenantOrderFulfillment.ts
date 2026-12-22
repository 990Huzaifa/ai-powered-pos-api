import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantOrderFulfillment1797606000008 implements MigrationInterface {
    name = 'TenantOrderFulfillment1797606000008';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."orders_fulfillment_type_enum" AS ENUM('PICKUP', 'DELIVERY')`,
        );
        await queryRunner.query(
            `ALTER TABLE "orders" ADD "fulfillmentType" "public"."orders_fulfillment_type_enum" NOT NULL DEFAULT 'PICKUP'`,
        );
        await queryRunner.query(
            `UPDATE "orders" SET "fulfillmentType" = 'DELIVERY' WHERE "channel" = 'WHATSAPP'`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_orders_fulfillment_status" ON "orders" ("fulfillmentType", "status")`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_orders_channel_created_at" ON "orders" ("channel", "createdAt")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_orders_channel_created_at"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_orders_fulfillment_status"`);
        await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "fulfillmentType"`);
        await queryRunner.query(`DROP TYPE "public"."orders_fulfillment_type_enum"`);
    }
}
