import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RequirePermissions } from 'src/auth/require-permission.decorator';
import {
    CurrentBranch,
    CurrentBranchAccess,
} from 'src/common/tenant/current-branch.decorator';
import { TenantConnection } from 'src/common/tenant/tenant-connection.decorator';
import { SalonAppointmentStatus } from 'src/tenant-db/entities/salon-appointment.entity';
import { SalonPaymentMethod } from 'src/tenant-db/entities/salon-payment.entity';
import type { BranchAccess } from '../branches/branch-access';
import { TENANT_GUARDS } from '../tenant-guards';
import { SalonCatalogService } from './salon.service';

@Controller('tenant')
@UseGuards(...TENANT_GUARDS)
export class SalonController {
    constructor(private readonly service: SalonCatalogService) {}

    @Get('salons')
    @RequirePermissions('BRANCH_READ')
    listSalons(@TenantConnection() db: DataSource) {
        return this.service.listSalons(db);
    }

    @Post('salons')
    @RequirePermissions('BRANCH_MANAGE')
    createSalon(
        @TenantConnection() db: DataSource,
        @Body() dto: { name: string; slug?: string; address?: string; contactPhone?: string },
    ) {
        return this.service.createSalon(db, dto);
    }

    @Get('services/categories')
    @RequirePermissions('SERVICE_READ')
    listCategories(@TenantConnection() db: DataSource, @Query('salonId') salonId?: string) {
        return this.service.listCategories(db, salonId);
    }

    @Post('services/categories')
    @RequirePermissions('SERVICE_WRITE')
    createCategory(
        @TenantConnection() db: DataSource,
        @Body() dto: { salonId: string; name: string },
    ) {
        return this.service.createCategory(db, dto);
    }

    @Get('services')
    @RequirePermissions('SERVICE_READ')
    listServices(@TenantConnection() db: DataSource, @Query('salonId') salonId?: string) {
        return this.service.listServices(db, salonId);
    }

    @Post('services')
    @RequirePermissions('SERVICE_WRITE')
    createService(
        @TenantConnection() db: DataSource,
        @Body()
        dto: {
            salonId: string;
            categoryId: string;
            name: string;
            durationMinutes?: number;
            price: string;
            description?: string;
        },
    ) {
        return this.service.createService(db, dto);
    }

    @Patch('services/:id')
    @RequirePermissions('SERVICE_WRITE')
    updateService(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: Partial<{ name: string; durationMinutes: number; price: string }>,
    ) {
        return this.service.updateService(db, id, dto);
    }

    @Patch('services/:id/active')
    @RequirePermissions('SERVICE_TOGGLE')
    toggleService(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: { active: boolean },
    ) {
        return this.service.updateService(db, id, { active: !!dto.active });
    }

    @Delete('services/:id')
    @RequirePermissions('SERVICE_WRITE')
    deleteService(@TenantConnection() db: DataSource, @Param('id', ParseUUIDPipe) id: string) {
        return this.service.deleteService(db, id);
    }

    @Get('services/deals')
    @RequirePermissions('SERVICE_READ')
    listDeals(@TenantConnection() db: DataSource, @Query('salonId') salonId?: string) {
        return this.service.listDeals(db, salonId);
    }

    @Post('services/deals')
    @RequirePermissions('SERVICE_WRITE')
    createDeal(
        @TenantConnection() db: DataSource,
        @Body()
        dto: {
            salonId: string;
            name: string;
            price: string;
            description?: string;
            items: { serviceId: string; quantity: number }[];
        },
    ) {
        return this.service.createDeal(db, dto);
    }

    @Patch('services/deals/:id')
    @RequirePermissions('SERVICE_WRITE')
    updateDeal(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body()
        dto: {
            name?: string;
            price?: string;
            description?: string;
            active?: boolean;
            available?: boolean;
            items?: { serviceId: string; quantity: number }[];
        },
    ) {
        return this.service.updateDeal(db, id, dto);
    }

    @Delete('services/deals/:id')
    @RequirePermissions('SERVICE_WRITE')
    deleteDeal(@TenantConnection() db: DataSource, @Param('id', ParseUUIDPipe) id: string) {
        return this.service.deleteDeal(db, id);
    }

    @Get('appointments')
    @RequirePermissions('APPOINTMENT_READ')
    listAppointments(
        @TenantConnection() db: DataSource,
        @CurrentBranch(true) branch: { id: string } | undefined,
        @CurrentBranchAccess() access: BranchAccess,
        @Query('salonId') salonId?: string,
    ) {
        return this.service.listAppointments(db, access, branch, salonId);
    }

    @Post('appointments')
    @RequirePermissions('APPOINTMENT_MANAGE')
    createAppointment(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Body()
        dto: {
            salonId: string;
            branchId: string;
            customerId?: string;
            staffUserId?: string;
            startsAt?: string;
            serviceIds?: string[];
            items?: { serviceId?: string; dealId?: string; quantity?: number }[];
            notes?: string;
            payNow?: boolean;
            paymentMethod?: 'CASH' | 'ONLINE';
        },
    ) {
        return this.service.createAppointment(db, access, {
            ...dto,
            paymentMethod:
                dto.paymentMethod === 'ONLINE' ? SalonPaymentMethod.ONLINE : SalonPaymentMethod.CASH,
        });
    }

    @Patch('appointments/:id')
    @RequirePermissions('APPOINTMENT_MANAGE')
    updateAppointment(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body()
        dto: {
            status?: SalonAppointmentStatus;
            startsAt?: string;
            notes?: string;
            items?: { serviceId?: string; dealId?: string; quantity?: number }[];
        },
    ) {
        return this.service.updateAppointment(db, id, dto);
    }

    @Delete('appointments/:id')
    @RequirePermissions('APPOINTMENT_MANAGE')
    deleteAppointment(@TenantConnection() db: DataSource, @Param('id', ParseUUIDPipe) id: string) {
        return this.service.deleteAppointment(db, id);
    }
}
