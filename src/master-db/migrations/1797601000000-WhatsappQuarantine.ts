import { MigrationInterface, QueryRunner } from 'typeorm';

export class WhatsappQuarantine1797601000000 implements MigrationInterface {
    name = 'WhatsappQuarantine1797601000000';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "whatsapp_quarantine_events" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "phoneNumberId" character varying,
            "dedupeKey" character varying NOT NULL,
            "payload" jsonb NOT NULL,
            "reason" character varying NOT NULL,
            "receivedAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_whatsapp_quarantine_events" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_whatsapp_quarantine_events_dedupeKey" UNIQUE ("dedupeKey")
        )`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "whatsapp_quarantine_events"`);
    }
}
