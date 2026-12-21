import { MigrationInterface, QueryRunner } from 'typeorm';

export class TenantRiders1797613000015 implements MigrationInterface {
    name = 'TenantRiders1797613000015';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."riders_status_enum" AS ENUM('AVAILABLE', 'ON_ROUTE', 'OFFLINE')`,
        );
        await queryRunner.query(`
            CREATE TABLE "riders" (
                "id" uuid NOT NULL DEFAULT gen_random_uuid(),
                "fullName" character varying NOT NULL,
                "phone" character varying,
                "status" "public"."riders_status_enum" NOT NULL DEFAULT 'AVAILABLE',
                "isActive" boolean NOT NULL DEFAULT true,
                "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
                "branchId" uuid NOT NULL,
                CONSTRAINT "PK_riders" PRIMARY KEY ("id"),
                CONSTRAINT "FK_riders_branch" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION
            )
        `);
        await queryRunner.query(
            `CREATE INDEX "IDX_riders_branch_status" ON "riders" ("branchId", "status")`,
        );
        await queryRunner.query(
            `ALTER TABLE "delivery_records" ADD "riderId" uuid`,
        );
        await queryRunner.query(`
            ALTER TABLE "delivery_records"
            ADD CONSTRAINT "FK_delivery_records_rider"
            FOREIGN KEY ("riderId") REFERENCES "riders"("id")
            ON DELETE SET NULL ON UPDATE NO ACTION
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TABLE "delivery_records" DROP CONSTRAINT "FK_delivery_records_rider"`,
        );
        await queryRunner.query(
            `ALTER TABLE "delivery_records" DROP COLUMN "riderId"`,
        );
        await queryRunner.query(`DROP INDEX "public"."IDX_riders_branch_status"`);
        await queryRunner.query(`DROP TABLE "riders"`);
        await queryRunner.query(`DROP TYPE "public"."riders_status_enum"`);
    }
}
