import { IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class TenantSigninDto {
    @IsEmail()
    email: string;

    @IsString()
    @IsNotEmpty()
    password: string;

    @IsString()
    @IsNotEmpty()
    tenantCode: string;

    @IsOptional()
    @IsUUID()
    branchId?: string;
}

export class SwitchBranchDto {
    @IsUUID()
    branchId: string;
}
