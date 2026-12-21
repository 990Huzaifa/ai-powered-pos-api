import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class TenantSigninDto {
    @IsEmail()
    email: string;

    @IsString()
    @IsNotEmpty()
    password: string;

    @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value))
    @IsOptional()
    @IsString()
    tenantCode?: string;

    @IsOptional()
    @IsUUID()
    branchId?: string;
}

export class SwitchBranchDto {
    @IsUUID()
    branchId: string;
}
