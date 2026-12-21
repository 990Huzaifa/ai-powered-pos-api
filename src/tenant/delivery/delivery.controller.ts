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
import { TenantConnection } from 'src/common/tenant/tenant-connection.decorator';
import { TENANT_GUARDS } from '../tenant-guards';
import { DeliveryService } from './delivery.service';
import {
    CreateDeliveryZoneDto,
    DeliveryZoneQueryDto,
    UpdateDeliveryZoneDto,
} from './dto/delivery-zone.dto';

@Controller('tenant/delivery-zones')
@UseGuards(...TENANT_GUARDS)
export class DeliveryController {
    constructor(private readonly service: DeliveryService) {}

    @Get()
    @RequirePermissions('ORDER_READ')
    list(@TenantConnection() db: DataSource, @Query() q: DeliveryZoneQueryDto) {
        return this.service.list(db, q);
    }

    @Post()
    @RequirePermissions('ORDER_MANAGE')
    create(@TenantConnection() db: DataSource, @Body() dto: CreateDeliveryZoneDto) {
        return this.service.create(db, dto);
    }

    @Put(':id')
    @RequirePermissions('ORDER_MANAGE')
    update(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateDeliveryZoneDto,
    ) {
        return this.service.update(db, id, dto);
    }

    @Delete(':id')
    @RequirePermissions('ORDER_MANAGE')
    remove(@TenantConnection() db: DataSource, @Param('id', ParseUUIDPipe) id: string) {
        return this.service.remove(db, id);
    }
}
