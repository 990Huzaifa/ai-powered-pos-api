import { Controller, Get, UseGuards } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TenantJwtAuthGuard } from 'src/auth/tenant-jwt-auth.guard';
import { TenantPermissionGuard } from 'src/auth/tenant-permission.guard';
import { TenantJwtGuard } from 'src/common/guards/tenant-jwt.guard';
import { TenantConnectionGuard } from 'src/common/guards/tenant-connection.guard';
import {
    TenantConnection,
    TenantId,
} from 'src/common/tenant/tenant-connection.decorator';
import { TenantLimitsService } from './tenant-limits.service';

@Controller('tenant')
@UseGuards(
    TenantJwtAuthGuard,
    TenantJwtGuard,
    TenantConnectionGuard,
    TenantPermissionGuard,
)
export class TenantLimitsController {
    constructor(private readonly service: TenantLimitsService) {}

    @Get('limits')
    limits(@TenantConnection() db: DataSource, @TenantId() tenantId: string) {
        return this.service.get(db, tenantId);
    }
}
