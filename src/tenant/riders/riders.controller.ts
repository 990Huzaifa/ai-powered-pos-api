import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Put,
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
import { Branch } from 'src/tenant-db/entities/branch.entity';
import type { BranchAccess } from '../branches/branch-access';
import { TENANT_GUARDS } from '../tenant-guards';
import { CreateRiderDto, RiderQueryDto, UpdateRiderDto } from './dto/riders.dto';
import { RidersService } from './riders.service';

@Controller('tenant/riders')
@UseGuards(...TENANT_GUARDS)
export class RidersController {
    constructor(private readonly service: RidersService) {}

    @Get()
    @RequirePermissions('DELIVERY_MANAGE', 'ORDER_READ')
    list(
        @TenantConnection() db: DataSource,
        @Query() q: RiderQueryDto,
        @CurrentBranch(true) branch: Branch | undefined,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.list(db, q, { branch, access });
    }

    @Get(':id')
    @RequirePermissions('DELIVERY_MANAGE', 'ORDER_READ')
    get(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.get(db, id, access);
    }

    @Post()
    @RequirePermissions('DELIVERY_MANAGE')
    create(
        @TenantConnection() db: DataSource,
        @Body() dto: CreateRiderDto,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.create(db, dto, access);
    }

    @Put(':id')
    @RequirePermissions('DELIVERY_MANAGE')
    update(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateRiderDto,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.update(db, id, dto, access);
    }

    @Delete(':id')
    @RequirePermissions('DELIVERY_MANAGE')
    remove(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.remove(db, id, access);
    }
}
