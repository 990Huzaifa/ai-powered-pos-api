import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantOrderServingType1797607000009 implements MigrationInterface {
    name = 'TenantOrderServingType1797607000009';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "orders" ALTER COLUMN "fulfillmentType" DROP DEFAULT`,
        );
        await queryRunner.query(
            `ALTER TABLE "orders" ALTER COLUMN "fulfillmentType" TYPE text USING "fulfillmentType"::text`,
        );
        await queryRunner.query(
            `DROP TYPE "public"."orders_fulfillment_type_enum"`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."orders_fulfillment_type_enum" AS ENUM('SERVING', 'PICKUP', 'DELIVERY')`,
        );
        await queryRunner.query(
            `ALTER TABLE "orders" ALTER COLUMN "fulfillmentType" TYPE "public"."orders_fulfillment_type_enum" USING "fulfillmentType"::"public"."orders_fulfillment_type_enum"`,
        );
        await queryRunner.query(
            `ALTER TABLE "orders" ALTER COLUMN "fulfillmentType" SET DEFAULT 'PICKUP'`,
        );
        await queryRunner.query(
            `UPDATE "orders" SET "fulfillmentType" = 'SERVING' WHERE "channel" = 'POS' AND "fulfillmentType" = 'PICKUP'`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `UPDATE "orders" SET "fulfillmentType" = 'PICKUP' WHERE "fulfillmentType" = 'SERVING'`,
        );
        await queryRunner.query(
            `ALTER TABLE "orders" ALTER COLUMN "fulfillmentType" DROP DEFAULT`,
        );
        await queryRunner.query(
            `ALTER TABLE "orders" ALTER COLUMN "fulfillmentType" TYPE text USING "fulfillmentType"::text`,
        );
        await queryRunner.query(
            `DROP TYPE "public"."orders_fulfillment_type_enum"`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."orders_fulfillment_type_enum" AS ENUM('PICKUP', 'DELIVERY')`,
        );
        await queryRunner.query(
            `ALTER TABLE "orders" ALTER COLUMN "fulfillmentType" TYPE "public"."orders_fulfillment_type_enum" USING "fulfillmentType"::"public"."orders_fulfillment_type_enum"`,
        );
        await queryRunner.query(
            `ALTER TABLE "orders" ALTER COLUMN "fulfillmentType" SET DEFAULT 'PICKUP'`,
        );
    }
}
