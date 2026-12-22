import { MigrationInterface, QueryRunner } from 'typeorm';

export class SalonCore1797700000001 implements MigrationInterface {
    name = 'SalonCore1797700000001';

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `CREATE TYPE "public"."salon_branches_status_enum" AS ENUM('ACTIVE', 'SUSPENDED')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."salon_appointments_status_enum" AS ENUM('BOOKED', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."salon_payments_method_enum" AS ENUM('CASH', 'CARD', 'ONLINE')`,
        );
        await queryRunner.query(
            `CREATE TYPE "public"."salon_payments_status_enum" AS ENUM('UNPAID', 'PAID', 'REFUNDED')`,
        );

        await queryRunner.query(`CREATE TABLE "salons" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "name" character varying NOT NULL,
            "slug" character varying NOT NULL,
            "address" text NOT NULL DEFAULT '',
            "contactPhone" character varying,
            "isActive" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salons" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_salons_slug" UNIQUE ("slug")
        )`);

        await queryRunner.query(`CREATE TABLE "salon_branches" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "salonId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "code" character varying(32) NOT NULL,
            "address" text NOT NULL DEFAULT '',
            "contactPhone" character varying,
            "status" "public"."salon_branches_status_enum" NOT NULL DEFAULT 'ACTIVE',
            "isDefault" boolean NOT NULL DEFAULT false,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salon_branches" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_salon_branches_salon_code" UNIQUE ("salonId", "code"),
            CONSTRAINT "FK_salon_branches_salon" FOREIGN KEY ("salonId") REFERENCES "salons"("id") ON DELETE RESTRICT
        )`);

        await queryRunner.query(`CREATE TABLE "salon_user_branches" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "userId" uuid NOT NULL,
            "branchId" uuid NOT NULL,
            "isDefault" boolean NOT NULL DEFAULT false,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salon_user_branches" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_salon_user_branches_user_branch" UNIQUE ("userId", "branchId"),
            CONSTRAINT "FK_salon_user_branches_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE,
            CONSTRAINT "FK_salon_user_branches_branch" FOREIGN KEY ("branchId") REFERENCES "salon_branches"("id") ON DELETE CASCADE
        )`);

        await queryRunner.query(`CREATE TABLE "salon_customers" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "salonId" uuid NOT NULL,
            "displayName" character varying NOT NULL,
            "phone" character varying NOT NULL,
            "email" character varying,
            "isWalkIn" boolean NOT NULL DEFAULT false,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salon_customers" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_salon_customers_salon_phone" UNIQUE ("salonId", "phone"),
            CONSTRAINT "FK_salon_customers_salon" FOREIGN KEY ("salonId") REFERENCES "salons"("id") ON DELETE RESTRICT
        )`);

        await queryRunner.query(`CREATE TABLE "salon_service_categories" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "salonId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "sortOrder" integer NOT NULL DEFAULT 0,
            "active" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salon_service_categories" PRIMARY KEY ("id"),
            CONSTRAINT "FK_salon_service_categories_salon" FOREIGN KEY ("salonId") REFERENCES "salons"("id") ON DELETE CASCADE
        )`);

        await queryRunner.query(`CREATE TABLE "salon_services" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "salonId" uuid NOT NULL,
            "categoryId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "description" text,
            "durationMinutes" integer NOT NULL DEFAULT 30,
            "price" bigint NOT NULL DEFAULT 0,
            "active" boolean NOT NULL DEFAULT true,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salon_services" PRIMARY KEY ("id"),
            CONSTRAINT "CHK_salon_services_price" CHECK ("price" >= 0),
            CONSTRAINT "CHK_salon_services_duration" CHECK ("durationMinutes" > 0),
            CONSTRAINT "FK_salon_services_salon" FOREIGN KEY ("salonId") REFERENCES "salons"("id") ON DELETE CASCADE,
            CONSTRAINT "FK_salon_services_category" FOREIGN KEY ("categoryId") REFERENCES "salon_service_categories"("id") ON DELETE RESTRICT
        )`);

        await queryRunner.query(`CREATE TABLE "salon_appointment_counters" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "branchId" uuid NOT NULL,
            "nextNumber" bigint NOT NULL DEFAULT 1,
            CONSTRAINT "PK_salon_appointment_counters" PRIMARY KEY ("id"),
            CONSTRAINT "UQ_salon_appointment_counters_branch" UNIQUE ("branchId"),
            CONSTRAINT "FK_salon_appointment_counters_branch" FOREIGN KEY ("branchId") REFERENCES "salon_branches"("id") ON DELETE CASCADE
        )`);

        await queryRunner.query(`CREATE TABLE "salon_appointments" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "salonId" uuid NOT NULL,
            "branchId" uuid NOT NULL,
            "customerId" uuid NOT NULL,
            "staffUserId" uuid,
            "appointmentNumber" character varying NOT NULL,
            "status" "public"."salon_appointments_status_enum" NOT NULL DEFAULT 'BOOKED',
            "startsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "endsAt" TIMESTAMP WITH TIME ZONE NOT NULL,
            "total" bigint NOT NULL DEFAULT 0,
            "notes" text,
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salon_appointments" PRIMARY KEY ("id"),
            CONSTRAINT "FK_salon_appointments_salon" FOREIGN KEY ("salonId") REFERENCES "salons"("id") ON DELETE RESTRICT,
            CONSTRAINT "FK_salon_appointments_branch" FOREIGN KEY ("branchId") REFERENCES "salon_branches"("id") ON DELETE RESTRICT,
            CONSTRAINT "FK_salon_appointments_customer" FOREIGN KEY ("customerId") REFERENCES "salon_customers"("id") ON DELETE RESTRICT,
            CONSTRAINT "FK_salon_appointments_staff" FOREIGN KEY ("staffUserId") REFERENCES "users"("id") ON DELETE SET NULL
        )`);

        await queryRunner.query(`CREATE TABLE "salon_appointment_items" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "appointmentId" uuid NOT NULL,
            "serviceId" uuid NOT NULL,
            "name" character varying NOT NULL,
            "durationMinutes" integer NOT NULL,
            "price" bigint NOT NULL,
            CONSTRAINT "PK_salon_appointment_items" PRIMARY KEY ("id"),
            CONSTRAINT "FK_salon_appointment_items_appointment" FOREIGN KEY ("appointmentId") REFERENCES "salon_appointments"("id") ON DELETE CASCADE,
            CONSTRAINT "FK_salon_appointment_items_service" FOREIGN KEY ("serviceId") REFERENCES "salon_services"("id") ON DELETE RESTRICT
        )`);

        await queryRunner.query(`CREATE TABLE "salon_payments" (
            "id" uuid NOT NULL DEFAULT gen_random_uuid(),
            "appointmentId" uuid NOT NULL,
            "branchId" uuid NOT NULL,
            "amount" bigint NOT NULL,
            "method" "public"."salon_payments_method_enum" NOT NULL DEFAULT 'CASH',
            "status" "public"."salon_payments_status_enum" NOT NULL DEFAULT 'UNPAID',
            "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
            CONSTRAINT "PK_salon_payments" PRIMARY KEY ("id"),
            CONSTRAINT "FK_salon_payments_appointment" FOREIGN KEY ("appointmentId") REFERENCES "salon_appointments"("id") ON DELETE RESTRICT,
            CONSTRAINT "FK_salon_payments_branch" FOREIGN KEY ("branchId") REFERENCES "salon_branches"("id") ON DELETE RESTRICT
        )`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "salon_payments"`);
        await queryRunner.query(`DROP TABLE "salon_appointment_items"`);
        await queryRunner.query(`DROP TABLE "salon_appointments"`);
        await queryRunner.query(`DROP TABLE "salon_appointment_counters"`);
        await queryRunner.query(`DROP TABLE "salon_services"`);
        await queryRunner.query(`DROP TABLE "salon_service_categories"`);
        await queryRunner.query(`DROP TABLE "salon_customers"`);
        await queryRunner.query(`DROP TABLE "salon_user_branches"`);
        await queryRunner.query(`DROP TABLE "salon_branches"`);
        await queryRunner.query(`DROP TABLE "salons"`);
        await queryRunner.query(`DROP TYPE "public"."salon_payments_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."salon_payments_method_enum"`);
        await queryRunner.query(`DROP TYPE "public"."salon_appointments_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."salon_branches_status_enum"`);
    }
}
