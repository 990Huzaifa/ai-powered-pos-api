import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    ParseUUIDPipe,
    Patch,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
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
import {
    CreatePosOrderDto,
    OrderQueryDto,
    UpdateOrderDeliveryDto,
    UpdateOrderPaymentDto,
    UpdateOrderStatusDto,
} from './dto/orders.dto';
import { OrdersService } from './orders.service';

@Controller('tenant/orders')
@UseGuards(...TENANT_GUARDS)
export class OrdersController {
    constructor(private readonly service: OrdersService) {}

    @Get()
    @RequirePermissions('ORDER_READ')
    list(
        @TenantConnection() db: DataSource,
        @Query() q: OrderQueryDto,
        @CurrentBranch(true) branch: Branch | undefined,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.list(db, q, { branch, access });
    }

    @Post()
    @RequirePermissions('ORDER_MANAGE')
    createPos(
        @TenantConnection() db: DataSource,
        @Body() dto: CreatePosOrderDto,
        @Req() req: Request,
        @CurrentBranch() branch: Branch,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        const { userId, tenantId } = req.user as { userId: string; tenantId: string };
        return this.service.createPos(db, dto, userId, branch, access, tenantId);
    }

    @Get(':id')
    @RequirePermissions('ORDER_READ')
    get(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.get(db, id, access);
    }

    @Patch(':id/status')
    @RequirePermissions('ORDER_MANAGE')
    updateStatus(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateOrderStatusDto,
        @Req() req: Request,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        const { userId, tenantId } = req.user as { userId: string; tenantId: string };
        return this.service.updateStatus(db, id, dto, userId, access, tenantId);
    }

    @Patch(':id/payment')
    @RequirePermissions('ORDER_MANAGE')
    updatePayment(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateOrderPaymentDto,
        @Req() req: Request,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        const { userId, tenantId } = req.user as { userId: string; tenantId: string };
        return this.service.updatePayment(db, id, dto, userId, access, tenantId);
    }

    @Patch(':id/delivery')
    @RequirePermissions('DELIVERY_MANAGE')
    updateDelivery(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateOrderDeliveryDto,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.updateDelivery(db, id, dto, access);
    }

    @Delete(':id')
    @RequirePermissions('ORDER_DELETE')
    remove(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.remove(db, id, access);
    }
}
