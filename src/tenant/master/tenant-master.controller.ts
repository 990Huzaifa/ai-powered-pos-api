import { Controller, Get, UseGuards } from '@nestjs/common';
import { TenantJwtAuthGuard } from 'src/auth/tenant-jwt-auth.guard';
import { TenantPermissionGuard } from 'src/auth/tenant-permission.guard';
import { TenantJwtGuard } from 'src/common/guards/tenant-jwt.guard';
import { TenantConnectionGuard } from 'src/common/guards/tenant-connection.guard';
import { TenantId } from 'src/common/tenant/tenant-connection.decorator';
import { TenantMasterService } from './tenant-master.service';

@Controller('tenant')
@UseGuards(
    TenantJwtAuthGuard,
    TenantJwtGuard,
    TenantConnectionGuard,
    TenantPermissionGuard,
)
export class TenantMasterController {
    constructor(private readonly service: TenantMasterService) {}

    @Get('master')
    master(@TenantId() tenantId: string) {
        return this.service.get(tenantId);
    }
}
