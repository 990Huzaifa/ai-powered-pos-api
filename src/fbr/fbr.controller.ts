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
import { TenantConnection, TenantId } from 'src/common/tenant/tenant-connection.decorator';
import { TENANT_GUARDS } from 'src/tenant/tenant-guards';
import { FbrBuyerLookupDto, FbrQuoteQueryDto, UpdateFbrSettingsDto } from './dto/fbr.dto';
import { FbrService } from './fbr.service';

@Controller('tenant/fbr')
@UseGuards(...TENANT_GUARDS)
export class FbrController {
    constructor(private readonly fbr: FbrService) {}

    @Get('status')
    @RequirePermissions('ORDER_READ')
    async status(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Query('restaurantId') restaurantId?: string,
    ) {
        const enabled = await this.fbr.isModuleEnabled(tenantId);
        if (!enabled) return { enabled: false };
        if (!restaurantId) return { enabled: true };
        const settings = await this.fbr.getOrCreateSettings(db, restaurantId);
        return { enabled: true, settings: this.fbr.presentSettings(settings) };
    }

    @Get('settings')
    @RequirePermissions('FBR_READ')
    async settings(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Query('restaurantId', ParseUUIDPipe) restaurantId: string,
    ) {
        await this.fbr.assertModule(tenantId);
        return this.fbr.presentSettings(await this.fbr.getOrCreateSettings(db, restaurantId));
    }

    @Put('settings')
    @RequirePermissions('FBR_MANAGE')
    async save(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Body() dto: UpdateFbrSettingsDto,
    ) {
        await this.fbr.assertModule(tenantId);
        return this.fbr.saveSettings(db, dto);
    }

    @Get('quote')
    @RequirePermissions('ORDER_MANAGE')
    quote(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Query() q: FbrQuoteQueryDto,
    ) {
        return this.fbr.quote(db, tenantId, q.restaurantId, q.subtotal, q.tender, q.paymentMethod);
    }

    @Get('invoices')
    @RequirePermissions('FBR_READ')
    async invoices(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Query('restaurantId') restaurantId?: string,
    ) {
        await this.fbr.assertModule(tenantId);
        return this.fbr.listInvoices(db, restaurantId);
    }

    @Post('invoices/:id/retry')
    @RequirePermissions('FBR_MANAGE')
    async retry(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        await this.fbr.assertModule(tenantId);
        return this.fbr.retry(db, id);
    }

    @Post('orders/:id/submit')
    @RequirePermissions('FBR_MANAGE')
    async submit(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        await this.fbr.assertModule(tenantId);
        return this.fbr.submitSale(db, id);
    }

    @Post('sandbox-test')
    @RequirePermissions('FBR_MANAGE')
    async sandbox(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Body() body: { restaurantId: string },
    ) {
        await this.fbr.assertModule(tenantId);
        return this.fbr.sandboxTest(db, body.restaurantId);
    }

    @Get('reference/:kind')
    @RequirePermissions('FBR_READ')
    async reference(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Param('kind') kind: 'provinces' | 'uom' | 'items' | 'doctypes' | 'transtypes' | 'sroitems',
        @Query('restaurantId', ParseUUIDPipe) restaurantId: string,
    ) {
        await this.fbr.assertModule(tenantId);
        return this.fbr.reference(db, restaurantId, kind);
    }

    @Post('buyer-lookup')
    @RequirePermissions('FBR_READ')
    async buyer(
        @TenantConnection() db: DataSource,
        @TenantId() tenantId: string,
        @Body() dto: FbrBuyerLookupDto,
    ) {
        await this.fbr.assertModule(tenantId);
        return this.fbr.lookupBuyer(db, dto.restaurantId, dto.registrationNo);
    }
}
