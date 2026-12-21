import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { PaymentStatus } from 'src/tenant-db/enums';
import { IsMoney } from '../../common/money.decorator';

export class PaymentQueryDto {
    @IsOptional()
    @IsUUID()
    orderId?: string;

    @IsOptional()
    @IsEnum(PaymentStatus)
    status?: PaymentStatus;

    @IsOptional()
    @IsString()
    branchId?: string;
}

export class CreateRefundDto {
    @IsMoney()
    amount: string;

    @IsString()
    @IsNotEmpty()
    reason: string;
}
