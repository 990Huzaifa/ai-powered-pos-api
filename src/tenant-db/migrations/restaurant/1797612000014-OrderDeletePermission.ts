import { MigrationInterface, QueryRunner } from 'typeorm';

export class OrderDeletePermission1797612000014 implements MigrationInterface {
    name = 'OrderDeletePermission1797612000014';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            INSERT INTO "permissions" ("id", "code", "name", "isActive", "createdAt", "updatedAt")
            SELECT gen_random_uuid(), 'ORDER_DELETE', 'Delete orders', true, now(), now()
            WHERE NOT EXISTS (
                SELECT 1 FROM "permissions" WHERE "code" = 'ORDER_DELETE'
            )
        `);

        await queryRunner.query(`
            INSERT INTO "role_permissions" ("roleId", "permissionId")
            SELECT r."id", p."id"
            FROM "roles" r
            CROSS JOIN "permissions" p
            WHERE r."code" IN ('SUPER_ADMIN', 'OWNER', 'MANAGER')
              AND p."code" = 'ORDER_DELETE'
              AND NOT EXISTS (
                  SELECT 1
                  FROM "role_permissions" rp
                  WHERE rp."roleId" = r."id" AND rp."permissionId" = p."id"
              )
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            DELETE FROM "role_permissions"
            WHERE "permissionId" IN (
                SELECT "id" FROM "permissions" WHERE "code" = 'ORDER_DELETE'
            )
        `);
        await queryRunner.query(`DELETE FROM "permissions" WHERE "code" = 'ORDER_DELETE'`);
    }
}
