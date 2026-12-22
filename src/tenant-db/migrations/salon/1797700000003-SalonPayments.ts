import { MigrationInterface, QueryRunner } from 'typeorm';

export class SalonPayments1797700000003 implements MigrationInterface {
    name = 'SalonPayments1797700000003';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TYPE "public"."salon_payments_status_enum" ADD VALUE IF NOT EXISTS 'PENDING'`,
        );
        await queryRunner.query(`ALTER TABLE "salon_payments" ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "salon_payments" ADD COLUMN IF NOT EXISTS "proofKey" character varying`);
        await queryRunner.query(`ALTER TABLE "salon_payments" ADD COLUMN IF NOT EXISTS "proofMime" character varying`);
        await queryRunner.query(
            `ALTER TABLE "salon_payments" ADD COLUMN IF NOT EXISTS "proofReceivedAt" TIMESTAMP WITH TIME ZONE`,
        );
        await queryRunner.query(`ALTER TABLE "salon_branches" ADD COLUMN IF NOT EXISTS "bankName" character varying`);
        await queryRunner.query(`ALTER TABLE "salon_branches" ADD COLUMN IF NOT EXISTS "accountTitle" character varying`);
        await queryRunner.query(`ALTER TABLE "salon_branches" ADD COLUMN IF NOT EXISTS "accountNumber" character varying`);
        await queryRunner.query(`ALTER TABLE "salon_branches" ADD COLUMN IF NOT EXISTS "iban" character varying`);
        await queryRunner.query(`ALTER TABLE "salon_branches" ADD COLUMN IF NOT EXISTS "paymentNote" text`);
        await queryRunner.query(
            `UPDATE "salon_payments" SET "paidAt" = "updatedAt" WHERE "status" = 'PAID' AND "paidAt" IS NULL`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "salon_branches" DROP COLUMN IF EXISTS "paymentNote"`);
        await queryRunner.query(`ALTER TABLE "salon_branches" DROP COLUMN IF EXISTS "iban"`);
        await queryRunner.query(`ALTER TABLE "salon_branches" DROP COLUMN IF EXISTS "accountNumber"`);
        await queryRunner.query(`ALTER TABLE "salon_branches" DROP COLUMN IF EXISTS "accountTitle"`);
        await queryRunner.query(`ALTER TABLE "salon_branches" DROP COLUMN IF EXISTS "bankName"`);
        await queryRunner.query(`ALTER TABLE "salon_payments" DROP COLUMN IF EXISTS "proofReceivedAt"`);
        await queryRunner.query(`ALTER TABLE "salon_payments" DROP COLUMN IF EXISTS "proofMime"`);
        await queryRunner.query(`ALTER TABLE "salon_payments" DROP COLUMN IF EXISTS "proofKey"`);
        await queryRunner.query(`ALTER TABLE "salon_payments" DROP COLUMN IF EXISTS "paidAt"`);
    }
}
