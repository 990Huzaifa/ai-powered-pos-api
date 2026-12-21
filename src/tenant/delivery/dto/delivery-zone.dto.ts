import { OmitType, PartialType } from '@nestjs/mapped-types';
import {
    IsBoolean,
    IsIn,
    IsInt,
    IsNotEmpty,
    IsNumber,
    IsOptional,
    IsString,
    IsUUID,
    Max,
    Min,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { IsMoney } from '../../common/money.decorator';

export class CircleZoneRulesDto {
    @IsIn(['circle'])
    type: 'circle';

    @IsNumber()
    @Min(-90)
    @Max(90)
    lat: number;

    @IsNumber()
    @Min(-180)
    @Max(180)
    lng: number;

    @IsNumber()
    @Min(50)
    @Max(50000)
    radiusMeters: number;

    @IsOptional()
    @IsString()
    label?: string | null;
}

export class CreateDeliveryZoneDto {
    @IsUUID()
    restaurantId: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsMoney()
    fee: string;

    @IsOptional()
    @IsMoney()
    minimumOrder?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    etaMinutes?: number;

    @IsOptional()
    @ValidateNested()
    @Type(() => CircleZoneRulesDto)
    rules?: CircleZoneRulesDto;

    @IsOptional()
    @IsBoolean()
    active?: boolean;
}

export class UpdateDeliveryZoneDto extends PartialType(
    OmitType(CreateDeliveryZoneDto, ['restaurantId'] as const),
) {}

export class DeliveryZoneQueryDto {
    @IsOptional()
    @IsUUID()
    restaurantId?: string;
}
