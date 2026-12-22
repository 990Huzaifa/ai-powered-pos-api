import {
    Body,
    Controller,
    Delete,
    Get,
    NotFoundException,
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
import { isSalonDb } from '../salon/salon-db';
import { SalonCatalogService } from '../salon/salon.service';
import { toBranchView } from './branch-access';
import { SalonBranch } from 'src/tenant-db/entities/salon-branch.entity';
import {
    BranchQueryDto,
    CreateBranchDto,
    UpdateBranchDto,
} from './dto/branch.dto';

@Controller('tenant/branches')
@UseGuards(...TENANT_GUARDS)
export class BranchesController {
    constructor(
        private readonly service: BranchesService,
        private readonly salon: SalonCatalogService,
    ) {}

    @Get()
    @RequirePermissions('BRANCH_READ')
    async list(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Query() q: BranchQueryDto,
    ) {
        if (isSalonDb(db)) {
            const rows = await this.salon.listBranches(db, access, q.restaurantId);
            return rows.map(toBranchView);
        }
        return this.service.list(db, access, q.restaurantId);
    }

    @Post()
    @RequirePermissions('BRANCH_MANAGE')
    async create(
        @TenantConnection() db: DataSource,
        @Body() dto: CreateBranchDto,
        @Req() req: Request,
    ) {
        if (isSalonDb(db)) {
            const branch = await this.salon.createBranch(db, {
                salonId: dto.restaurantId,
                name: dto.name,
                code: dto.code,
                address: dto.address,
                contactPhone: dto.contactPhone,
                bankName: dto.bankName,
                accountTitle: dto.accountTitle,
                accountNumber: dto.accountNumber,
                iban: dto.iban,
                paymentNote: dto.paymentNote,
            });
            return toBranchView(branch);
        }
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
    async get(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        if (isSalonDb(db)) {
            const rows = await this.salon.listBranches(db, access);
            const branch = rows.find((row) => row.id === id);
            if (!branch) throw new NotFoundException('Branch not found');
            return toBranchView(branch);
        }
        return this.service.get(db, access, id);
    }

    @Put(':id')
    @RequirePermissions('BRANCH_MANAGE')
    async update(
        @TenantConnection() db: DataSource,
        @CurrentBranchAccess() access: BranchAccess,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateBranchDto,
    ) {
        if (isSalonDb(db)) {
            const repo = db.getRepository(SalonBranch);
            const branch = await repo.findOne({ where: { id }, relations: ['salon'] });
            if (!branch) throw new NotFoundException('Branch not found');
            if (dto.name) branch.name = dto.name;
            if (dto.address !== undefined) branch.address = dto.address;
            if (dto.contactPhone !== undefined) branch.contactPhone = dto.contactPhone;
            if (dto.bankName !== undefined) branch.bankName = dto.bankName?.trim() || null;
            if (dto.accountTitle !== undefined) branch.accountTitle = dto.accountTitle?.trim() || null;
            if (dto.accountNumber !== undefined) branch.accountNumber = dto.accountNumber?.trim() || null;
            if (dto.iban !== undefined) branch.iban = dto.iban?.trim() || null;
            if (dto.paymentNote !== undefined) branch.paymentNote = dto.paymentNote?.trim() || null;
            return toBranchView(await repo.save(branch));
        }
        return this.service.update(db, access, id, dto);
    }
}
