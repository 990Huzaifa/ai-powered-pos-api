import { MigrationInterface, QueryRunner } from 'typeorm';

export class WhatsappOnePerBranch1797609000011 implements MigrationInterface {
    name = 'WhatsappOnePerBranch1797609000011';

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Keep the newest row per branch if duplicates exist
        await queryRunner.query(`
            DELETE FROM "whatsapp_accounts" a
            USING "whatsapp_accounts" b
            WHERE a."branchId" = b."branchId"
              AND a."createdAt" < b."createdAt"
        `);
        await queryRunner.query(
            `CREATE UNIQUE INDEX "UQ_whatsapp_accounts_branchId" ON "whatsapp_accounts" ("branchId")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "UQ_whatsapp_accounts_branchId"`);
    }
}
