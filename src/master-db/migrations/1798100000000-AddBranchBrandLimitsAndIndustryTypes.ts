import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddBranchBrandLimitsAndIndustryTypes1798100000000 implements MigrationInterface {
    name = 'AddBranchBrandLimitsAndIndustryTypes1798100000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TYPE "public"."plan_limits_limitkey_enum" ADD VALUE IF NOT EXISTS 'BRANCHES'`,
        );

        await queryRunner.query(`
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1
                    FROM pg_enum e
                    JOIN pg_type t ON t.oid = e.enumtypid
                    WHERE t.typname = 'plan_limits_limitkey_enum' AND e.enumlabel = 'RESTAURANT'
                ) AND NOT EXISTS (
                    SELECT 1
                    FROM pg_enum e
                    JOIN pg_type t ON t.oid = e.enumtypid
                    WHERE t.typname = 'plan_limits_limitkey_enum' AND e.enumlabel = 'BRAND'
                ) THEN
                    ALTER TYPE "public"."plan_limits_limitkey_enum" RENAME VALUE 'RESTAURANT' TO 'BRAND';
                ELSIF NOT EXISTS (
                    SELECT 1
                    FROM pg_enum e
                    JOIN pg_type t ON t.oid = e.enumtypid
                    WHERE t.typname = 'plan_limits_limitkey_enum' AND e.enumlabel = 'BRAND'
                ) THEN
                    ALTER TYPE "public"."plan_limits_limitkey_enum" ADD VALUE 'BRAND';
                END IF;
            END
            $$;
        `);

        await queryRunner.query(
            `UPDATE "plan_limits" SET "limitKey" = 'BRAND' WHERE "limitKey"::text = 'RESTAURANT'`,
        );
        await queryRunner.query(
            `UPDATE "addons" SET "limitKey" = 'BRAND' WHERE "limitKey" = 'RESTAURANT'`,
        );

        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" DROP DEFAULT`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" TYPE text USING "industryType"::text`,
        );
        await queryRunner.query(
            `UPDATE "tenants" SET "industryType" = 'BRAND' WHERE "industryType" IS NULL OR "industryType" NOT IN ('BRAND', 'SALOON', 'CLINIC')`,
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

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" DROP NOT NULL`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" DROP DEFAULT`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" TYPE text USING "industryType"::text`,
        );
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."tenants_industrytype_enum"`);
        await queryRunner.query(
            `CREATE TYPE "public"."tenants_industrytype_enum" AS ENUM('SOFTWARE', 'RETAIL', 'SERVICES', 'BRAND', 'MANUFACTURING', 'WHOLESALE', 'OTHER')`,
        );
        await queryRunner.query(
            `UPDATE "tenants" SET "industryType" = 'BRAND' WHERE "industryType" IN ('SALOON', 'CLINIC')`,
        );
        await queryRunner.query(
            `ALTER TABLE "tenants" ALTER COLUMN "industryType" TYPE "public"."tenants_industrytype_enum" USING "industryType"::"public"."tenants_industrytype_enum"`,
        );

        await queryRunner.query(
            `DELETE FROM "plan_limits" WHERE "limitKey"::text IN ('BRANCHES', 'BRAND')`,
        );
        await queryRunner.query(
            `ALTER TYPE "public"."plan_limits_limitkey_enum" RENAME TO "plan_limits_limitkey_enum_old"`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."plan_limits_limitkey_enum" AS ENUM('USER', 'STORAGE', 'BUSINESS', 'EMPLOYEES', 'SQL_AGENT_DAILY', 'SQL_AGENT_MONTHLY', 'WHATSAPP', 'DAILY_BACKUP')`,
        );
        await queryRunner.query(
            `ALTER TABLE "plan_limits" ALTER COLUMN "limitKey" TYPE "public"."plan_limits_limitkey_enum" USING "limitKey"::text::"public"."plan_limits_limitkey_enum"`,
        );
        await queryRunner.query(`DROP TYPE "public"."plan_limits_limitkey_enum_old"`);
    }
}
