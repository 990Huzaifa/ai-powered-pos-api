import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddFbrSalesTaxModule1798300000000 implements MigrationInterface {
    name = 'AddFbrSalesTaxModule1798300000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "modules" ADD COLUMN IF NOT EXISTS "defaultEnabled" boolean NOT NULL DEFAULT true`,
        );
        await queryRunner.query(`
            INSERT INTO "modules" ("id", "key", "name", "description", "isActive", "defaultEnabled", "createdAt", "updatedAt")
            SELECT gen_random_uuid(), 'FBR_SALES_TAX', 'FBR Sales Tax', 'Optional FBR digital invoicing for sales tax', true, false, now(), now()
            WHERE NOT EXISTS (SELECT 1 FROM "modules" WHERE "key" = 'FBR_SALES_TAX')
        `);
        await queryRunner.query(`
            INSERT INTO "tenant_modules" ("id", "enabled", "createdAt", "updatedAt", "tenantId", "moduleId")
            SELECT gen_random_uuid(), false, now(), now(), t.id, m.id
            FROM "tenants" t
            CROSS JOIN "modules" m
            WHERE m."key" = 'FBR_SALES_TAX'
              AND NOT EXISTS (
                  SELECT 1 FROM "tenant_modules" tm
                  WHERE tm."tenantId" = t.id AND tm."moduleId" = m.id
              )
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DELETE FROM "tenant_modules"
            WHERE "moduleId" IN (SELECT "id" FROM "modules" WHERE "key" = 'FBR_SALES_TAX')
        `);
        await queryRunner.query(`DELETE FROM "modules" WHERE "key" = 'FBR_SALES_TAX'`);
        await queryRunner.query(`ALTER TABLE "modules" DROP COLUMN IF EXISTS "defaultEnabled"`);
    }
}
