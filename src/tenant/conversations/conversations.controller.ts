import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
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
import { ConversationsService } from './conversations.service';
import { ConversationQueryDto, UpdateConversationDto } from './dto/conversations.dto';

@Controller('tenant/conversations')
@UseGuards(...TENANT_GUARDS)
@RequirePermissions('CONVERSATION_MANAGE')
export class ConversationsController {
    constructor(private readonly service: ConversationsService) {}

    @Get()
    list(
        @TenantConnection() db: DataSource,
        @Query() q: ConversationQueryDto,
        @CurrentBranch(true) branch: Branch | undefined,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.list(db, q, { branch, access });
    }

    @Post('clear')
    clear(
        @TenantConnection() db: DataSource,
        @CurrentBranch(true) branch: Branch | undefined,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.clearAll(db, { branch, access });
    }

    @Get(':id')
    get(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.get(db, id, access);
    }

    @Patch(':id')
    update(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateConversationDto,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.update(db, id, dto, access);
    }

    @Delete(':id')
    remove(
        @TenantConnection() db: DataSource,
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentBranchAccess() access: BranchAccess,
    ) {
        return this.service.remove(db, id, access);
    }
}
