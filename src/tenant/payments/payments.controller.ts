import {
    BadRequestException,
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
    Req,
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
import { CreateRefundDto, PaymentQueryDto } from './dto/payments.dto';
import { PaymentsService } from './payments.service';
import { isSalonDb } from '../salon/salon-db';
import { SalonCatalogService } from '../salon/salon.service';
import { SalonPaymentMethod, SalonPaymentStatus } from 'src/tenant-db/entities/salon-payment.entity';

@Controller('tenant/payments')
@UseGuards(...TENANT_GUARDS)
export class PaymentsController {
    constructor(
        private readonly service: PaymentsService,
        private readonly salon: SalonCatalogService,
    ) {}

    @Get()
    @RequirePermissions('PAYMENT_READ')
    list(
        @TenantConnection() db: DataSource,
        @Query() q: PaymentQueryDto,
        @CurrentBranch(true) branch: Branch | undefined,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        if (isSalonDb(db)) return this.salon.listPayments(db, access, branch);
        return this.service.list(db, q, { branch, access });
    }

    @Get(':id')
    @RequirePermissions('PAYMENT_READ')
    get(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        if (isSalonDb(db)) return this.salon.getPayment(db, id, access);
        return this.service.get(db, id, access);
    }

    @Patch(':id')
    @RequirePermissions('PAYMENT_MANAGE')
    record(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: { status?: SalonPaymentStatus; method?: SalonPaymentMethod },
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        if (!isSalonDb(db)) {
            throw new BadRequestException('Use order payment update');
        }
        return this.salon.recordPayment(db, id, dto, access);
    }

    @Post(':id/refunds')
    @RequirePermissions('PAYMENT_REFUND')
    createRefund(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: CreateRefundDto,
        @CurrentBranchAccess() access: BranchAccess,
        @Req() req: { user?: { tenantId?: string } },
    ) {
        return this.service.createRefund(db, id, dto, access, req.user?.tenantId);
    }
}
