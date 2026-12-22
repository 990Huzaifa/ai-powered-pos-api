import {
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Query,
    UseGuards,
} from '@nestjs/common';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { DataSource } from 'typeorm';
import { RequirePermissions } from 'src/auth/require-permission.decorator';
import { TenantConnection } from 'src/common/tenant/tenant-connection.decorator';
import { TENANT_GUARDS } from '../tenant-guards';
import { CustomersService } from './customers.service';
import { isSalonDb } from '../salon/salon-db';
import { SalonCatalogService } from '../salon/salon.service';
import { SalonCustomer } from 'src/tenant-db/entities/salon-customer.entity';
import { NotFoundException } from '@nestjs/common';

class CustomerQueryDto {
    @IsOptional()
    @IsUUID()
    restaurantId?: string;

    @IsOptional()
    @IsString()
    q?: string;
}

@Controller('tenant/customers')
@UseGuards(...TENANT_GUARDS)
export class CustomersController {
    constructor(
        private readonly service: CustomersService,
        private readonly salon: SalonCatalogService,
    ) {}

    @Get()
    @RequirePermissions('CUSTOMER_READ')
    list(@TenantConnection() db: DataSource, @Query() q: CustomerQueryDto) {
        if (isSalonDb(db)) return this.salon.listCustomers(db, q.restaurantId, q.q);
        return this.service.list(db, q.restaurantId, q.q);
    }

    @Get(':id')
    @RequirePermissions('CUSTOMER_READ')
    async get(@TenantConnection() db: DataSource, @Param('id', ParseUUIDPipe) id: string) {
        if (isSalonDb(db)) {
            const customer = await db.getRepository(SalonCustomer).findOne({
                where: { id },
                relations: ['salon'],
            });
            if (!customer) throw new NotFoundException('Customer not found');
            return { ...customer, addresses: [], recentOrders: [] };
        }
        return this.service.get(db, id);
    }

    @Delete(':id')
    @RequirePermissions('CUSTOMER_READ')
    remove(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.service.remove(db, id);
    }
}
