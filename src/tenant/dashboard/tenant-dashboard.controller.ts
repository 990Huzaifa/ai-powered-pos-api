import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RequirePermissions } from 'src/auth/require-permission.decorator';
import {
    CurrentBranch,
    CurrentBranchAccess,
} from 'src/common/tenant/current-branch.decorator';
import { TenantConnection } from 'src/common/tenant/tenant-connection.decorator';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import type { BranchAccess } from '../branches/branch-access';
import { TENANT_GUARDS } from '../tenant-guards';
import { TenantDashboardService } from './tenant-dashboard.service';

@Controller('tenant/dashboard')
@UseGuards(...TENANT_GUARDS)
export class TenantDashboardController {
    constructor(private readonly service: TenantDashboardService) {}

    @Get('stats')
    @RequirePermissions('ORDER_READ', 'APPOINTMENT_READ')
    stats(
        @TenantConnection() db: DataSource,
        @CurrentBranch(true) branch: Branch | undefined,
        @CurrentBranchAccess() access: BranchAccess,
        @Query('branchId') requestedBranch?: string,
    ) {
        return this.service.stats(db, { branch, access }, requestedBranch);
    }
}
