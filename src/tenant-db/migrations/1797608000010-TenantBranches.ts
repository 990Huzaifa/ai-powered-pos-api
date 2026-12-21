import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantBranches1797608000010 implements MigrationInterface {
    name = 'TenantBranches1797608000010';

    public async up(queryRunner: QueryRunner): Promise<void> {
        const q = (sql: string) => queryRunner.query(sql);

        // Tables
        await q(
            `CREATE TYPE "public"."branches_status_enum" AS ENUM('ACTIVE', 'SUSPENDED')`,
        );
        await q(`CREATE TABLE "branches" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "restaurantId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "code" character varying(32) NOT NULL,
            "address" text NOT NULL DEFAULT '',
            "contactPhone" character varying,
            "status" "public"."branches_status_enum" NOT NULL DEFAULT 'ACTIVE',
            "isDefault" boolean NOT NULL DEFAULT false,
            "settings" jsonb NOT NULL DEFAULT '{}',
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_branches" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_branches_restaurant_code" UNIQUE ("restaurantId", "code"),
            CONSTRAINT "FK_branches_restaurant" FOREIGN KEY ("restaurantId") REFERENCES "restaurants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        )`);
        await q(
            `CREATE UNIQUE INDEX "UQ_branches_one_default_per_restaurant" ON "branches" ("restaurantId") WHERE "isDefault" = true`,
        );

        await q(`CREATE TABLE "user_branches" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "userId" uuid NOT NULL,
            "branchId" uuid NOT NULL,
            "isDefault" boolean NOT NULL DEFAULT false,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_user_branches" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_user_branches_user_branch" UNIQUE ("userId", "branchId"),
            CONSTRAINT "FK_user_branches_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_user_branches_branch" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await q(
            `CREATE INDEX "IDX_user_branches_branchId" ON "user_branches" ("branchId")`,
        );

        // One default MAIN branch per restaurant
        await q(`INSERT INTO "branches"
            ("restaurantId", "name", "code", "address", "contactPhone", "status", "isDefault", "settings")
            SELECT r."id", r."name", 'MAIN', r."address", r."contactPhone",
                   r."status"::text::"public"."branches_status_enum", true, '{}'::jsonb
            FROM "restaurants" r`);

        // Every existing user keeps access to every default branch
        await q(`INSERT INTO "user_branches" ("userId", "branchId", "isDefault")
            SELECT u."id", b."id", true
            FROM "users" u CROSS JOIN "branches" b
            WHERE b."isDefault" = true`);

        // whatsapp_accounts
        await q(`ALTER TABLE "whatsapp_accounts" ADD "branchId" uuid`);
        await q(`UPDATE "whatsapp_accounts" w SET "branchId" = b."id"
            FROM "branches" b
            WHERE b."restaurantId" = w."restaurantId" AND b."isDefault" = true`);
        await q(
            `ALTER TABLE "whatsapp_accounts" ALTER COLUMN "branchId" SET NOT NULL`,
        );
        await q(
            `ALTER TABLE "whatsapp_accounts" ADD CONSTRAINT "FK_whatsapp_accounts_branch" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
        await q(
            `CREATE INDEX "IDX_whatsapp_accounts_branchId" ON "whatsapp_accounts" ("branchId")`,
        );

        // orders: branch-wise, order number unique per branch
        await q(`ALTER TABLE "orders" ADD "branchId" uuid`);
        await q(`UPDATE "orders" o SET "branchId" = b."id"
            FROM "branches" b
            WHERE b."restaurantId" = o."restaurantId" AND b."isDefault" = true`);
        await q(`ALTER TABLE "orders" ALTER COLUMN "branchId" SET NOT NULL`);
        await q(
            `ALTER TABLE "orders" ADD CONSTRAINT "FK_orders_branch" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
        await q(
            `ALTER TABLE "orders" DROP CONSTRAINT "UQ_orders_orderNumber"`,
        );
        await q(
            `ALTER TABLE "orders" ADD CONSTRAINT "UQ_orders_branch_order_number" UNIQUE ("branchId", "orderNumber")`,
        );
        await q(
            `CREATE INDEX "IDX_orders_branch_created_at" ON "orders" ("branchId", "createdAt")`,
        );

        // order_counters: one counter per branch (existing counter continues on MAIN)
        await q(`ALTER TABLE "order_counters" ADD "branchId" uuid`);
        await q(`UPDATE "order_counters" c SET "branchId" = b."id"
            FROM "branches" b
            WHERE b."restaurantId" = c."restaurantId" AND b."isDefault" = true`);
        await q(`ALTER TABLE "order_counters" ALTER COLUMN "branchId" SET NOT NULL`);
        await q(
            `ALTER TABLE "order_counters" ADD CONSTRAINT "FK_order_counters_branch" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
        );
        await q(
            `ALTER TABLE "order_counters" ADD CONSTRAINT "UQ_order_counters_branch" UNIQUE ("branchId")`,
        );
        await q(
            `ALTER TABLE "order_counters" DROP CONSTRAINT "UQ_order_counters_restaurant"`,
        );
        await q(
            `CREATE INDEX "IDX_order_counters_restaurantId" ON "order_counters" ("restaurantId")`,
        );

        // carts (nullable)
        await q(`ALTER TABLE "carts" ADD "branchId" uuid`);
        await q(`UPDATE "carts" c SET "branchId" = b."id"
            FROM "branches" b
            WHERE b."restaurantId" = c."restaurantId" AND b."isDefault" = true`);
        await q(
            `ALTER TABLE "carts" ADD CONSTRAINT "FK_carts_branch" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
        );
        await q(`CREATE INDEX "IDX_carts_branchId" ON "carts" ("branchId")`);

        // Permissions (idempotent; roles may not exist yet on fresh tenants)
        await q(`INSERT INTO "permissions" ("code", "name") VALUES
            ('BRANCH_READ', 'View branches'),
            ('BRANCH_MANAGE', 'Manage branches')
            ON CONFLICT ("code") DO NOTHING`);
        await q(`INSERT INTO "role_permissions" ("roleId", "permissionId")
            SELECT r."id", p."id"
            FROM "roles" r CROSS JOIN "permissions" p
            WHERE r."code" IN ('SUPER_ADMIN', 'OWNER', 'MANAGER')
              AND p."code" IN ('BRANCH_READ', 'BRANCH_MANAGE')
            ON CONFLICT DO NOTHING`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const q = (sql: string) => queryRunner.query(sql);

        await q(`DELETE FROM "permissions" WHERE "code" IN ('BRANCH_READ', 'BRANCH_MANAGE')`);

        await q(`DROP INDEX "IDX_carts_branchId"`);
        await q(`ALTER TABLE "carts" DROP CONSTRAINT "FK_carts_branch"`);
        await q(`ALTER TABLE "carts" DROP COLUMN "branchId"`);

        await q(`DROP INDEX "IDX_order_counters_restaurantId"`);
        await q(`ALTER TABLE "order_counters" DROP CONSTRAINT "UQ_order_counters_branch"`);
        await q(`ALTER TABLE "order_counters" DROP CONSTRAINT "FK_order_counters_branch"`);
        await q(`ALTER TABLE "order_counters" DROP COLUMN "branchId"`);
        await q(
            `ALTER TABLE "order_counters" ADD CONSTRAINT "UQ_order_counters_restaurant" UNIQUE ("restaurantId")`,
        );

        await q(`DROP INDEX "IDX_orders_branch_created_at"`);
        await q(`ALTER TABLE "orders" DROP CONSTRAINT "UQ_orders_branch_order_number"`);
        await q(`ALTER TABLE "orders" DROP CONSTRAINT "FK_orders_branch"`);
        await q(`ALTER TABLE "orders" DROP COLUMN "branchId"`);
        await q(
            `ALTER TABLE "orders" ADD CONSTRAINT "UQ_orders_orderNumber" UNIQUE ("orderNumber")`,
        );

        await q(`DROP INDEX "IDX_whatsapp_accounts_branchId"`);
        await q(`ALTER TABLE "whatsapp_accounts" DROP CONSTRAINT "FK_whatsapp_accounts_branch"`);
        await q(`ALTER TABLE "whatsapp_accounts" DROP COLUMN "branchId"`);

        await q(`DROP TABLE "user_branches"`);
        await q(`DROP TABLE "branches"`);
        await q(`DROP TYPE "public"."branches_status_enum"`);
    }
}
