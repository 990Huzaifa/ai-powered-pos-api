import { OmitType, PartialType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
    ArrayMinSize,
    IsArray,
    IsBoolean,
    IsDateString,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUUID,
    Length,
    Max,
    Min,
    ValidateNested,
} from 'class-validator';
import { IsMoney } from '../../common/money.decorator';

// Categories
export class CreateCategoryDto {
    @IsUUID()
    restaurantId: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsOptional()
    @IsInt()
    sortOrder?: number;

    @IsOptional()
    @IsBoolean()
    active?: boolean;
}

export class UpdateCategoryDto extends PartialType(
    OmitType(CreateCategoryDto, ['restaurantId'] as const),
) {}

export class CategoryQueryDto {
    @IsOptional()
    @IsUUID()
    restaurantId?: string;
}

// Items
export class CreateMenuItemDto {
    @IsUUID()
    restaurantId: string;

    @IsUUID()
    categoryId: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsMoney()
    basePrice: string;

    @IsOptional()
    @IsString()
    @Length(3, 3)
    currency?: string;

    @IsOptional()
    @IsString()
    @IsNotEmpty()
    sku?: string;

    @IsOptional()
    @IsString()
    imageKey?: string;

    @IsOptional()
    @IsString()
    hsCode?: string;

    @IsOptional()
    @IsString()
    uom?: string;

    @IsOptional()
    @IsString()
    saleType?: string;

    @IsOptional()
    @IsString()
    taxRate?: string;

    @IsOptional()
    @IsString()
    sroScheduleNo?: string;

    @IsOptional()
    @IsString()
    sroItemSerialNo?: string;

    @IsOptional()
    @IsBoolean()
    active?: boolean;

    @IsOptional()
    @IsBoolean()
    available?: boolean;
}

export class UpdateMenuItemDto extends PartialType(
    OmitType(CreateMenuItemDto, ['restaurantId'] as const),
) {}

export class MenuItemQueryDto {
    @IsOptional()
    @IsUUID()
    restaurantId?: string;

    @IsOptional()
    @IsUUID()
    categoryId?: string;

    @IsOptional()
    @IsString()
    q?: string;
}

// Variants
export class CreateVariantDto {
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsMoney()
    price: string;

    @IsOptional()
    @IsBoolean()
    available?: boolean;

    @IsOptional()
    @IsInt()
    sortOrder?: number;
}

export class UpdateVariantDto extends PartialType(CreateVariantDto) {}

// Modifier groups
export class CreateModifierGroupDto {
    @IsUUID()
    restaurantId: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    minSelect?: number;

    @IsOptional()
    @IsInt()
    @Min(0)
    maxSelect?: number;

    @IsOptional()
    @IsBoolean()
    active?: boolean;
}

export class UpdateModifierGroupDto extends PartialType(
    OmitType(CreateModifierGroupDto, ['restaurantId'] as const),
) {}

// Modifiers
export class CreateModifierDto {
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsMoney()
    extraPrice: string;

    @IsOptional()
    @IsBoolean()
    available?: boolean;
}

export class UpdateModifierDto extends PartialType(CreateModifierDto) {}

export class DealComponentDto {
    @IsUUID()
    menuItemId: string;

    @IsOptional()
    @IsUUID()
    variantId?: string;

    @IsInt()
    @Min(1)
    @Max(99)
    quantity: number;

    @IsOptional()
    @IsInt()
    sortOrder?: number;
}

export class CreateDealDto {
    @IsUUID()
    restaurantId: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsMoney()
    price: string;

    @IsOptional()
    @IsString()
    @Length(3, 3)
    currency?: string;

    @IsOptional()
    @IsString()
    imageKey?: string;

    @IsOptional()
    @IsBoolean()
    active?: boolean;

    @IsOptional()
    @IsBoolean()
    available?: boolean;

    @IsOptional()
    @IsDateString()
    startsAt?: string | null;

    @IsOptional()
    @IsDateString()
    endsAt?: string | null;

    @IsOptional()
    @IsInt()
    sortOrder?: number;

    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => DealComponentDto)
    items: DealComponentDto[];
}

export class UpdateDealDto extends PartialType(
    OmitType(CreateDealDto, ['restaurantId'] as const),
) {}

export class DealQueryDto {
    @IsOptional()
    @IsUUID()
    restaurantId?: string;
}
