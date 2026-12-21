import { OmitType, PartialType } from '@nestjs/mapped-types';
import { Transform } from 'class-transformer';
import {
    IsBoolean,
    IsEnum,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUUID,
} from 'class-validator';
import { RiderStatus } from 'src/tenant-db/enums';

export class CreateRiderDto {
    @IsUUID()
    branchId: string;

    @IsString()
    @IsNotEmpty()
    fullName: string;

    @IsOptional()
    @IsString()
    phone?: string | null;

    @IsOptional()
    @IsEnum(RiderStatus)
    status?: RiderStatus;

    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}

export class UpdateRiderDto extends PartialType(
    OmitType(CreateRiderDto, ['branchId'] as const),
) {}

export class RiderQueryDto {
    @IsOptional()
    @IsUUID()
    branchId?: string;

    @IsOptional()
    @IsEnum(RiderStatus)
    status?: RiderStatus;

    @IsOptional()
    @Transform(({ value }) => value === true || value === 'true')
    @IsBoolean()
    availableOnly?: boolean;
}
