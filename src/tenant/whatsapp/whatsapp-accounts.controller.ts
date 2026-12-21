import {
    Body,
    Controller,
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
import { CurrentBranchAccess } from 'src/common/tenant/current-branch.decorator';
import { TenantConnection } from 'src/common/tenant/tenant-connection.decorator';
import { TENANT_GUARDS } from '../tenant-guards';
import type { BranchAccess } from '../branches/branch-access';
import {
    ConnectWhatsappDto,
    ReconnectWhatsappDto,
    UpdateWhatsappDto,
    WhatsappAccountQueryDto,
} from './dto/whatsapp-account.dto';
import { WhatsappAccountsService } from './whatsapp-accounts.service';

@Controller('tenant/whatsapp')
@UseGuards(...TENANT_GUARDS)
export class WhatsappAccountsController {
    constructor(private readonly service: WhatsappAccountsService) {}

    @Get('config')
    @RequirePermissions('WHATSAPP_MANAGE')
    config() {
        return this.service.config();
    }

    @Get('accounts')
    @RequirePermissions('WHATSAPP_MANAGE')
    list(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Query() q: WhatsappAccountQueryDto,
    ) {
        return this.service.list(db, access, q);
    }

    @Get('accounts/:id')
    @RequirePermissions('WHATSAPP_MANAGE')
    get(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.service.get(db, access, id);
    }

    @Post('accounts/connect')
    @RequirePermissions('WHATSAPP_MANAGE')
    connect(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Body() dto: ConnectWhatsappDto,
    ) {
        return this.service.connect(db, access, dto);
    }

    @Put('accounts/:id')
    @RequirePermissions('WHATSAPP_MANAGE')
    update(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateWhatsappDto,
    ) {
        return this.service.update(db, access, id, dto);
    }

    @Get('accounts/:id/qr')
    @RequirePermissions('WHATSAPP_MANAGE')
    qr(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.service.qr(db, access, id);
    }

    @Get('accounts/:id/session')
    @RequirePermissions('WHATSAPP_MANAGE')
    sessionStatus(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.service.sessionStatus(db, access, id);
    }

    @Post('accounts/:id/reconnect')
    @RequirePermissions('WHATSAPP_MANAGE')
    reconnect(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() _dto: ReconnectWhatsappDto,
    ) {
        return this.service.reconnect(db, access, id);
    }

    @Put('accounts/:id/disconnect')
    @RequirePermissions('WHATSAPP_MANAGE')
    disconnect(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.service.disconnect(db, access, id);
    }
}
