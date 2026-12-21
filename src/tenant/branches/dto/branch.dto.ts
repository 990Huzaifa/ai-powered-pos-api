import {
    IsEnum,
    IsNotEmpty,
    IsObject,
    IsOptional,
    IsString,
    IsUUID,
    Matches,
    MaxLength,
} from 'class-validator';
import { BranchStatus } from 'src/tenant-db/enums';

const CODE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;

export class BranchQueryDto {
    @IsOptional()
    @IsUUID()
    restaurantId?: string;

    @IsOptional()
    @IsString()
    branchId?: string;
}

export class CreateBranchDto {
    @IsUUID()
    restaurantId: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @Matches(CODE_RE, {
        message: 'code must be 1-32 letters, numbers, dashes or underscores',
    })
    code: string;

    @IsOptional()
    @IsString()
    address?: string;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    contactPhone?: string;

    @IsOptional()
    @IsString()
    @MaxLength(80)
    bankName?: string;

    @IsOptional()
    @IsString()
    @MaxLength(80)
    accountTitle?: string;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    accountNumber?: string;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    iban?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    paymentNote?: string;
}

export class UpdateBranchDto {
    @IsOptional()
    @IsString()
    @IsNotEmpty()
    name?: string;

    @IsOptional()
    @IsString()
    @Matches(CODE_RE, {
        message: 'code must be 1-32 letters, numbers, dashes or underscores',
    })
    code?: string;

    @IsOptional()
    @IsString()
    address?: string;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    contactPhone?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(80)
    bankName?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(80)
    accountTitle?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    accountNumber?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    iban?: string | null;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    paymentNote?: string | null;

    @IsOptional()
    @IsEnum(BranchStatus)
    status?: BranchStatus;

    @IsOptional()
    @IsObject()
    settings?: Record<string, unknown>;
}
