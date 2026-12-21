import { MigrationInterface, QueryRunner } from 'typeorm';

export class BranchMenuImages1797610000012 implements MigrationInterface {
    name = 'BranchMenuImages1797610000012';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "branch_menu_images" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "branchId" uuid NOT NULL,
            "s3Key" character varying NOT NULL,
            "mimeType" character varying(128),
            "originalName" character varying(255),
            "sortOrder" integer NOT NULL DEFAULT 0,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_branch_menu_images" PRIMARY KEY ("id"),
            CONSTRAINT "FK_branch_menu_images_branch" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION
        )`);
        await queryRunner.query(
            `CREATE INDEX "IDX_branch_menu_images_branchId" ON "branch_menu_images" ("branchId")`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_branch_menu_images_branchId"`);
        await queryRunner.query(`DROP TABLE "branch_menu_images"`);
    }
}
