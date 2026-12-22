import { Type } from 'class-transformer';
import {
    IsBoolean,
    IsEnum,
    IsInt,
    IsOptional,
    IsString,
    IsUUID,
    Max,
    Min,
} from 'class-validator';
import { FbrEnvironment, FbrTaxMode } from 'src/tenant-db/entities/fbr-settings.entity';

export class UpdateFbrSettingsDto {
    @IsUUID()
    restaurantId: string;

    @IsOptional()
    @IsBoolean()
    live?: boolean;

    @IsOptional()
    @IsString()
    sellerNtnCnic?: string;

    @IsOptional()
    @IsString()
    sellerBusinessName?: string;

    @IsOptional()
    @IsString()
    sellerProvince?: string;

    @IsOptional()
    @IsString()
    sellerAddress?: string;

    @IsOptional()
    @IsString()
    strn?: string;

    @IsOptional()
    @IsEnum(FbrEnvironment)
    environment?: FbrEnvironment;

    @IsOptional()
    @IsString()
    sandboxToken?: string;

    @IsOptional()
    @IsString()
    productionToken?: string;

    @IsOptional()
    @IsString()
    businessActivity?: string;

    @IsOptional()
    @IsString()
    sector?: string;

    @IsOptional()
    @IsString()
    sandboxScenarioId?: string;

    @IsOptional()
    @IsEnum(FbrTaxMode)
    taxMode?: FbrTaxMode;

    @IsOptional()
    @IsString()
    cashRate?: string;

    @IsOptional()
    @IsString()
    cardRate?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    @Max(10000)
    furtherTaxBps?: number;

    @IsOptional()
    @IsBoolean()
    pricesIncludeTax?: boolean;

    @IsOptional()
    @IsString()
    defaultHsCode?: string;

    @IsOptional()
    @IsString()
    defaultUom?: string;

    @IsOptional()
    @IsString()
    defaultSaleType?: string;

    @IsOptional()
    @IsString()
    defaultSroScheduleNo?: string;

    @IsOptional()
    @IsString()
    defaultSroItemSerialNo?: string;

    @IsOptional()
    @IsString()
    softwareRegNo?: string;
}

export class FbrQuoteQueryDto {
    @IsUUID()
    restaurantId: string;

    @IsString()
    subtotal: string;

    @IsOptional()
    @IsString()
    tender?: string;

    @IsOptional()
    @IsString()
    paymentMethod?: string;
}

export class FbrBuyerLookupDto {
    @IsUUID()
    restaurantId: string;

    @IsString()
    registrationNo: string;
}
