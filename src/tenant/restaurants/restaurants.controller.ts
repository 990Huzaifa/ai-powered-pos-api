import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Put,
    UseGuards,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { RequirePermissions } from 'src/auth/require-permission.decorator';
import { TenantConnection } from 'src/common/tenant/tenant-connection.decorator';
import { TENANT_GUARDS } from '../tenant-guards';
import {
    CreateRestaurantDto,
    SetRestaurantHoursDto,
    UpdateRestaurantDto,
} from './dto/restaurant.dto';
import { RestaurantsService } from './restaurants.service';
import { isSalonDb } from '../salon/salon-db';
import { SalonCatalogService } from '../salon/salon.service';

@Controller('tenant/restaurants')
@UseGuards(...TENANT_GUARDS)
export class RestaurantsController {
    constructor(
        private readonly service: RestaurantsService,
        private readonly salon: SalonCatalogService,
    ) {}

    @Get()
    @RequirePermissions('MENU_READ', 'BRANCH_READ', 'SERVICE_READ')
    list(@TenantConnection() db: DataSource) {
        if (isSalonDb(db)) return this.salon.listSalons(db);
        return this.service.list(db);
    }

    @Post()
    @RequirePermissions('MENU_WRITE')
    create(@TenantConnection() db: DataSource, @Body() dto: CreateRestaurantDto) {
        return this.service.create(db, dto);
    }

    @Get(':id')
    @RequirePermissions('MENU_READ')
    get(@TenantConnection() db: DataSource, @Param('id', ParseUUIDPipe) id: string) {
        return this.service.get(db, id);
    }

    @Put(':id')
    @RequirePermissions('MENU_WRITE')
    update(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateRestaurantDto,
    ) {
        return this.service.update(db, id, dto);
    }

    @Get(':id/hours')
    @RequirePermissions('MENU_READ')
    getHours(@TenantConnection() db: DataSource, @Param('id', ParseUUIDPipe) id: string) {
        return this.service.getHours(db, id);
    }

    @Put(':id/hours')
    @RequirePermissions('MENU_WRITE')
    setHours(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: SetRestaurantHoursDto,
    ) {
        return this.service.setHours(db, id, dto);
    }
}
