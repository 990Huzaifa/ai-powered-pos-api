import { MigrationInterface, QueryRunner } from 'typeorm';

export class BranchBankPaymentProof1797614000016 implements MigrationInterface {
    name = 'BranchBankPaymentProof1797614000016';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "branches" ADD "bankName" character varying`);
        await queryRunner.query(`ALTER TABLE "branches" ADD "accountTitle" character varying`);
        await queryRunner.query(`ALTER TABLE "branches" ADD "accountNumber" character varying`);
        await queryRunner.query(`ALTER TABLE "branches" ADD "iban" character varying`);
        await queryRunner.query(`ALTER TABLE "branches" ADD "paymentNote" text`);
        await queryRunner.query(`ALTER TABLE "payments" ADD "proofKey" character varying`);
        await queryRunner.query(`ALTER TABLE "payments" ADD "proofMime" character varying`);
        await queryRunner.query(
            `ALTER TABLE "payments" ADD "proofReceivedAt" TIMESTAMP WITH TIME ZONE`,
        );
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN "proofReceivedAt"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN "proofMime"`);
        await queryRunner.query(`ALTER TABLE "payments" DROP COLUMN "proofKey"`);
        await queryRunner.query(`ALTER TABLE "branches" DROP COLUMN "paymentNote"`);
        await queryRunner.query(`ALTER TABLE "branches" DROP COLUMN "iban"`);
        await queryRunner.query(`ALTER TABLE "branches" DROP COLUMN "accountNumber"`);
        await queryRunner.query(`ALTER TABLE "branches" DROP COLUMN "accountTitle"`);
        await queryRunner.query(`ALTER TABLE "branches" DROP COLUMN "bankName"`);
    }
}
