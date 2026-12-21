import { MigrationInterface, QueryRunner } from 'typeorm';

export class ReplaceBrandIndustryWithRestaurant1798200000000 implements MigrationInterface {
    name = 'ReplaceBrandIndustryWithRestaurant1798200000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" DROP DEFAULT`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" TYPE text USING "industryType"::text`,
        );
        await queryRunner.query(
            `UPDATE "tenants" SET "industryType" = 'RESTAURANT' WHERE "industryType" IS NULL OR "industryType" NOT IN ('RESTAURANT', 'SALOON', 'CLINIC')`,
        );
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."tenants_industrytype_enum"`);
        await queryRunner.query(
            `CREATE TYPE "public"."tenants_industrytype_enum" AS ENUM('RESTAURANT', 'SALOON', 'CLINIC')`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" TYPE "public"."tenants_industrytype_enum" USING "industryType"::"public"."tenants_industrytype_enum"`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" SET DEFAULT 'RESTAURANT'`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" SET NOT NULL`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" DROP DEFAULT`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" TYPE text USING "industryType"::text`,
        );
        await queryRunner.query(
            `UPDATE "tenants" SET "industryType" = 'BRAND' WHERE "industryType" = 'RESTAURANT'`,
        );
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."tenants_industrytype_enum"`);
        await queryRunner.query(
            `CREATE TYPE "public"."tenants_industrytype_enum" AS ENUM('BRAND', 'SALOON', 'CLINIC')`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" TYPE "public"."tenants_industrytype_enum" USING "industryType"::"public"."tenants_industrytype_enum"`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" SET DEFAULT 'BRAND'`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" SET NOT NULL`,
        );
    }
}
