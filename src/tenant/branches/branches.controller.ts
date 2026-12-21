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
    Req,
    UploadedFile,
    UseGuards,
    UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { memoryStorage } from 'multer';
import { DataSource } from 'typeorm';
import { RequirePermissions } from 'src/auth/require-permission.decorator';
import { CurrentBranchAccess } from 'src/common/tenant/current-branch.decorator';
import {
    TenantCode,
    TenantConnection,
} from 'src/common/tenant/tenant-connection.decorator';
import { TENANT_GUARDS } from '../tenant-guards';
import type { BranchAccess } from './branch-access';
import { BranchesService } from './branches.service';
import {
    BranchQueryDto,
    CreateBranchDto,
    UpdateBranchDto,
} from './dto/branch.dto';

@Controller('tenant/branches')
@UseGuards(...TENANT_GUARDS)
export class BranchesController {
    constructor(private readonly service: BranchesService) {}

    @Get()
    @RequirePermissions('BRANCH_READ')
    list(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Query() q: BranchQueryDto,
    ) {
        return this.service.list(db, access, q.restaurantId);
    }

    @Post()
    @RequirePermissions('BRANCH_MANAGE')
    create(
        @TenantConnection() db: DataSource,
        @Body() dto: CreateBranchDto,
        @Req() req: Request,
    ) {
        return this.service.create(
            db,
            dto,
            req.user as { userId: string; role?: string },
        );
    }

    @Get(':id/menu-images')
    @RequirePermissions('BRANCH_READ')
    listMenuImages(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.service.listMenuImages(db, access, id);
    }

    @Post(':id/menu-images')
    @RequirePermissions('BRANCH_MANAGE')
    @UseInterceptors(
        FileInterceptor('file', {
            storage: memoryStorage(),
            limits: { fileSize: 5 * 1024 * 1024 },
        }),
    )
    uploadMenuImage(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @TenantCode() tenantCode: string,
        @Param('id', ParseUUIDPipe) id: string,
        @UploadedFile() file: Express.Multer.File,
    ) {
        return this.service.uploadMenuImage(db, access, tenantCode, id, file);
    }

    @Delete(':id/menu-images/:imageId')
    @RequirePermissions('BRANCH_MANAGE')
    deleteMenuImage(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
        @Param('imageId', ParseUUIDPipe) imageId: string,
    ) {
        return this.service.deleteMenuImage(db, access, id, imageId);
    }

    @Get(':id')
    @RequirePermissions('BRANCH_READ')
    get(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.service.get(db, access, id);
    }

    @Put(':id')
    @RequirePermissions('BRANCH_MANAGE')
    update(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateBranchDto,
    ) {
        return this.service.update(db, access, id, dto);
    }
}
