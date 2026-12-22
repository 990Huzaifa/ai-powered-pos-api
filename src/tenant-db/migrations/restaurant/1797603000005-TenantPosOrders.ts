import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantPosOrders1797603000005 implements MigrationInterface {
    name = 'TenantPosOrders1797603000005';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."orders_channel_enum" AS ENUM('WHATSAPP', 'POS')`,
        );
        await queryRunner.query(
            `ALTER TABLE "orders" ADD "channel" "public"."orders_channel_enum" NOT NULL DEFAULT 'WHATSAPP'`,
        );
        await queryRunner.query(`ALTER TABLE "orders" ALTER COLUMN "cartId" DROP NOT NULL`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DELETE FROM "orders" WHERE "cartId" IS NULL`);
        await queryRunner.query(`ALTER TABLE "orders" ALTER COLUMN "cartId" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "channel"`);
        await queryRunner.query(`DROP TYPE "public"."orders_channel_enum"`);
    }
}
