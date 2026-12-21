import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantCustomerSource1797605000007 implements MigrationInterface {
    name = 'TenantCustomerSource1797605000007';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."customers_source_enum" AS ENUM('WALK_IN', 'WHATSAPP', 'POS')`,
        );
        await queryRunner.query(
            `ALTER TABLE "customers" ADD "source" "public"."customers_source_enum" NOT NULL DEFAULT 'POS'`,
        );
        await queryRunner.query(
            `UPDATE "customers" SET "source" = 'WHATSAPP' WHERE "waId" NOT LIKE 'pos:%' AND "waId" <> 'walkin'`,
        );
        await queryRunner.query(
            `UPDATE "customers" SET "source" = 'WALK_IN' WHERE "waId" = 'walkin'`,
        );
        await queryRunner.query(
            `CREATE INDEX "IDX_customers_restaurant_source" ON "customers" ("restaurantId", "source")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_customers_restaurant_source"`);
        await queryRunner.query(`ALTER TABLE "customers" DROP COLUMN "source"`);
        await queryRunner.query(`DROP TYPE "public"."customers_source_enum"`);
    }
}
