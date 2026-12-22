import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantIdentity1797600000001 implements MigrationInterface {
    name = 'TenantIdentity1797600000001';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "permissions" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "code" character varying NOT NULL,
            "name" character varying NOT NULL,
            "isActive" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_permissions" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_permissions_code" UNIQUE ("code")
        )`);

        await queryRunner.query(`CREATE TABLE "roles" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "code" character varying NOT NULL,
            "name" character varying NOT NULL,
            "isActive" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_roles" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_roles_code" UNIQUE ("code")
        )`);

        await queryRunner.query(`CREATE TABLE "role_permissions" (
            "roleId" uuid NOT NULL,
            "permissionId" uuid NOT NULL,
            CONSTRAINT "PK_role_permissions" PRIMARY KEY ("roleId", "permissionId"),
            CONSTRAINT "FK_role_permissions_role" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
            CONSTRAINT "FK_role_permissions_permission" FOREIGN KEY ("permissionId") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);

        await queryRunner.query(`CREATE TABLE "users" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "email" character varying NOT NULL,
            "fullName" character varying NOT NULL,
            "passwordHash" character varying NOT NULL,
            "isActive" boolean NOT NULL DEFAULT true,
            "roleId" uuid NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_users" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_users_email" UNIQUE ("email"),
            CONSTRAINT "FK_users_role" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
        )`);

        await queryRunner.query(
            `CREATE INDEX "IDX_users_roleId" ON "users" ("roleId")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "users"`);
        await queryRunner.query(`DROP TABLE "role_permissions"`);
        await queryRunner.query(`DROP TABLE "roles"`);
        await queryRunner.query(`DROP TABLE "permissions"`);
    }
}
