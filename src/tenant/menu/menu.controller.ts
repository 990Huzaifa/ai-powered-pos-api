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
import {
    CategoryQueryDto,
    CreateCategoryDto,
    CreateDealDto,
    CreateMenuItemDto,
    CreateModifierDto,
    CreateModifierGroupDto,
    CreateVariantDto,
    DealQueryDto,
    MenuItemQueryDto,
    UpdateCategoryDto,
    UpdateDealDto,
    UpdateMenuItemDto,
    UpdateModifierDto,
    UpdateModifierGroupDto,
    UpdateVariantDto,
} from './dto/menu.dto';
import { MenuService } from './menu.service';

const Id = () => Param('id', ParseUUIDPipe);

@Controller('tenant/menu')
@UseGuards(...TENANT_GUARDS)
export class MenuController {
    constructor(private readonly service: MenuService) {}

    // Categories
    @Get('categories')
    @RequirePermissions('MENU_READ')
    listCategories(@TenantConnection() db: DataSource, @Query() q: CategoryQueryDto) {
        return this.service.listCategories(db, q);
    }

    @Post('categories')
    @RequirePermissions('MENU_WRITE')
    createCategory(@TenantConnection() db: DataSource, @Body() dto: CreateCategoryDto) {
        return this.service.createCategory(db, dto);
    }

    @Put('categories/:id')
    @RequirePermissions('MENU_WRITE')
    updateCategory(
        @TenantConnection() db: DataSource,
        @Id() id: string,
        @Body() dto: UpdateCategoryDto,
    ) {
        return this.service.updateCategory(db, id, dto);
    }

    @Delete('categories/:id')
    @RequirePermissions('MENU_WRITE')
    deleteCategory(@TenantConnection() db: DataSource, @Id() id: string) {
        return this.service.deleteCategory(db, id);
    }

    // Items
    @Get('items')
    @RequirePermissions('MENU_READ')
    listItems(@TenantConnection() db: DataSource, @Query() q: MenuItemQueryDto) {
        return this.service.listItems(db, q);
    }

    @Post('items')
    @RequirePermissions('MENU_WRITE')
    createItem(@TenantConnection() db: DataSource, @Body() dto: CreateMenuItemDto) {
        return this.service.createItem(db, dto);
    }

    @Get('items/:id')
    @RequirePermissions('MENU_READ')
    getItem(@TenantConnection() db: DataSource, @Id() id: string) {
        return this.service.getItem(db, id);
    }

    @Put('items/:id')
    @RequirePermissions('MENU_WRITE')
    updateItem(
        @TenantConnection() db: DataSource,
        @Id() id: string,
        @Body() dto: UpdateMenuItemDto,
    ) {
        return this.service.updateItem(db, id, dto);
    }

    @Delete('items/:id')
    @RequirePermissions('MENU_WRITE')
    deleteItem(@TenantConnection() db: DataSource, @Id() id: string) {
        return this.service.deleteItem(db, id);
    }

    // Variants
    @Get('items/:id/variants')
    @RequirePermissions('MENU_READ')
    listVariants(@TenantConnection() db: DataSource, @Id() id: string) {
        return this.service.listVariants(db, id);
    }

    @Post('items/:id/variants')
    @RequirePermissions('MENU_WRITE')
    createVariant(
        @TenantConnection() db: DataSource,
        @Id() id: string,
        @Body() dto: CreateVariantDto,
    ) {
        return this.service.createVariant(db, id, dto);
    }

    @Put('variants/:id')
    @RequirePermissions('MENU_WRITE')
    updateVariant(
        @TenantConnection() db: DataSource,
        @Id() id: string,
        @Body() dto: UpdateVariantDto,
    ) {
        return this.service.updateVariant(db, id, dto);
    }

    @Delete('variants/:id')
    @RequirePermissions('MENU_WRITE')
    deleteVariant(@TenantConnection() db: DataSource, @Id() id: string) {
        return this.service.deleteVariant(db, id);
    }

    // Modifier groups
    @Get('modifier-groups')
    @RequirePermissions('MENU_READ')
    listModifierGroups(@TenantConnection() db: DataSource, @Query() q: CategoryQueryDto) {
        return this.service.listModifierGroups(db, q);
    }

    @Post('modifier-groups')
    @RequirePermissions('MENU_WRITE')
    createModifierGroup(
        @TenantConnection() db: DataSource,
        @Body() dto: CreateModifierGroupDto,
    ) {
        return this.service.createModifierGroup(db, dto);
    }

    @Put('modifier-groups/:id')
    @RequirePermissions('MENU_WRITE')
    updateModifierGroup(
        @TenantConnection() db: DataSource,
        @Id() id: string,
        @Body() dto: UpdateModifierGroupDto,
    ) {
        return this.service.updateModifierGroup(db, id, dto);
    }

    @Post('modifier-groups/:id/modifiers')
    @RequirePermissions('MENU_WRITE')
    createModifier(
        @TenantConnection() db: DataSource,
        @Id() id: string,
        @Body() dto: CreateModifierDto,
    ) {
        return this.service.createModifier(db, id, dto);
    }

    @Put('modifiers/:id')
    @RequirePermissions('MENU_WRITE')
    updateModifier(
        @TenantConnection() db: DataSource,
        @Id() id: string,
        @Body() dto: UpdateModifierDto,
    ) {
        return this.service.updateModifier(db, id, dto);
    }

    // Deals
    @Get('deals')
    @RequirePermissions('MENU_READ')
    listDeals(@TenantConnection() db: DataSource, @Query() q: DealQueryDto) {
        return this.service.listDeals(db, q);
    }

    @Post('deals')
    @RequirePermissions('MENU_WRITE')
    createDeal(@TenantConnection() db: DataSource, @Body() dto: CreateDealDto) {
        return this.service.createDeal(db, dto);
    }

    @Get('deals/:id')
    @RequirePermissions('MENU_READ')
    getDeal(@TenantConnection() db: DataSource, @Id() id: string) {
        return this.service.getDeal(db, id);
    }

    @Put('deals/:id')
    @RequirePermissions('MENU_WRITE')
    updateDeal(
        @TenantConnection() db: DataSource,
        @Id() id: string,
        @Body() dto: UpdateDealDto,
    ) {
        return this.service.updateDeal(db, id, dto);
    }

    @Delete('deals/:id')
    @RequirePermissions('MENU_WRITE')
    deleteDeal(@TenantConnection() db: DataSource, @Id() id: string) {
        return this.service.deleteDeal(db, id);
    }
}
