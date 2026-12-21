import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Put,
    Req,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { DataSource } from 'typeorm';
import { RequirePermissions } from 'src/auth/require-permission.decorator';
import { TenantConnection } from 'src/common/tenant/tenant-connection.decorator';
import { TENANT_GUARDS } from '../tenant-guards';
import { CreateStaffDto, UpdateStaffDto } from './dto/staff.dto';
import { StaffService } from './staff.service';

@Controller('tenant')
@UseGuards(...TENANT_GUARDS)
@RequirePermissions('STAFF_MANAGE')
export class StaffController {
    constructor(private readonly service: StaffService) {}

    @Get('staff')
    list(@TenantConnection() db: DataSource) {
        return this.service.list(db);
    }

    @Post('staff')
    create(@TenantConnection() db: DataSource, @Body() dto: CreateStaffDto) {
        return this.service.create(db, dto);
    }

    @Put('staff/:id')
    update(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateStaffDto,
        @Req() req: Request,
    ) {
        const { userId } = req.user as { userId: string };
        return this.service.update(db, id, dto, userId);
    }

    @Get('roles')
    listRoles(@TenantConnection() db: DataSource) {
        return this.service.listRoles(db);
    }
}
