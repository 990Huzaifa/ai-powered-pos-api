import { Type } from 'class-transformer';
import {
    ArrayMaxSize,
    IsArray,
    IsBoolean,
    IsEnum,
    IsInt,
    IsNotEmpty,
    IsObject,
    IsOptional,
    IsString,
    Matches,
    Max,
    Min,
    ValidateNested,
} from 'class-validator';
import { RestaurantStatus } from 'src/tenant-db/enums';

export class CreateRestaurantDto {
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
        message: 'slug must be lowercase letters, numbers and dashes',
    })
    slug: string;

    @IsOptional()
    @IsString()
    address?: string;

    @IsOptional()
    @IsString()
    contactPhone?: string;

    @IsOptional()
    @IsObject()
    settings?: Record<string, unknown>;
}

export class UpdateRestaurantDto {
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    name?: string;

    @IsOptional()
    @IsString()
    @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
        message: 'slug must be lowercase letters, numbers and dashes',
    })
    slug?: string;

    @IsOptional()
    @IsString()
    address?: string;

    @IsOptional()
    @IsString()
    contactPhone?: string | null;

    @IsOptional()
    @IsEnum(RestaurantStatus)
    status?: RestaurantStatus;

    @IsOptional()
    @IsObject()
    settings?: Record<string, unknown>;
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

export class RestaurantHourDto {
    @IsInt()
    @Min(0)
    @Max(6)
    weekday: number;

    @Matches(TIME, { message: 'opensAt must be HH:mm' })
    opensAt: string;

    @Matches(TIME, { message: 'closesAt must be HH:mm' })
    closesAt: string;

    @IsBoolean()
    isClosed: boolean;
}

export class SetRestaurantHoursDto {
    @IsArray()
    @ArrayMaxSize(14)
    @ValidateNested({ each: true })
    @Type(() => RestaurantHourDto)
    hours: RestaurantHourDto[];
}
