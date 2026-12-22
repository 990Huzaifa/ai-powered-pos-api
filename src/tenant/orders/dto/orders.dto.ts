import { Type } from 'class-transformer';
import {
    ArrayMinSize,
    IsArray,
    IsEnum,
    IsInt,
    IsOptional,
    IsString,
    IsUUID,
    Max,
    Min,
    ValidateIf,
    ValidateNested,
} from 'class-validator';
import {
    DeliveryStatus,
    OrderChannel,
    OrderFulfillmentType,
    OrderStatus,
    PaymentMethod,
    PaymentStatus,
} from 'src/tenant-db/enums';
import { IsMoney } from '../../common/money.decorator';

export enum PosPaymentChoice {
    OFFLINE = 'OFFLINE',
    ONLINE = 'ONLINE',
}

export class OrderQueryDto {
    @IsOptional()
    @IsEnum(OrderStatus)
    status?: OrderStatus;

    @IsOptional()
    @IsUUID()
    restaurantId?: string;

    /** Branch uuid or 'all' (owners/super admins: every branch; others: all assigned). */
    @IsOptional()
    @IsString()
    branchId?: string;

    @IsOptional()
    @IsEnum(OrderChannel)
    channel?: OrderChannel;

    @IsOptional()
    @IsEnum(OrderFulfillmentType)
    fulfillmentType?: OrderFulfillmentType;

    @IsOptional()
    @IsEnum(PaymentMethod)
    paymentMethod?: PaymentMethod;

    @IsOptional()
    @IsEnum(PaymentStatus)
    paymentStatus?: PaymentStatus;

    @IsOptional()
    @IsString()
    q?: string;
}

export class UpdateOrderStatusDto {
    @IsEnum(OrderStatus)
    status: OrderStatus;

    @IsOptional()
    @IsString()
    reason?: string;
}

export class UpdateOrderPaymentDto {
    @IsEnum(PaymentStatus)
    status: PaymentStatus;

    @IsOptional()
    @IsString()
    reason?: string;
}

export class PosOrderLineDto {
    @IsOptional()
    @IsUUID()
    menuItemId?: string;

    @IsOptional()
    @IsUUID()
    dealId?: string;

    @IsOptional()
    @IsUUID()
    variantId?: string;

    @IsInt()
    @Min(1)
    @Max(99)
    quantity: number;

    @IsOptional()
    @IsArray()
    @IsUUID('4', { each: true })
    modifierIds?: string[];

    @IsOptional()
    @IsString()
    instructions?: string;
}

export class CreatePosOrderDto {
    @IsOptional()
    @IsUUID()
    restaurantId?: string;

    @IsEnum(PosPaymentChoice)
    paymentMethod: PosPaymentChoice;

    @IsOptional()
    @IsString()
    tenderType?: string;

    @IsOptional()
    @IsString()
    buyerNtnCnic?: string;

    @IsOptional()
    @IsEnum(OrderFulfillmentType)
    fulfillmentType?: OrderFulfillmentType;

    @IsOptional()
    @IsString()
    customerName?: string;

    @IsOptional()
    @IsString()
    customerPhone?: string;

    @IsOptional()
    @IsString()
    note?: string;

    @ValidateIf((dto: CreatePosOrderDto) => dto.fulfillmentType === OrderFulfillmentType.DELIVERY)
    @IsString()
    deliveryAddress?: string;

    @IsOptional()
    @IsMoney()
    deliveryFee?: string;

    @IsArray()
    @ArrayMinSize(1)
    @ValidateNested({ each: true })
    @Type(() => PosOrderLineDto)
    items: PosOrderLineDto[];
}

export class UpdateOrderDeliveryDto {
    @IsEnum(DeliveryStatus)
    status: DeliveryStatus;

    @IsOptional()
    @ValidateIf((_, value) => value !== null && value !== undefined)
    @IsUUID()
    riderId?: string | null;

    @IsOptional()
    @IsString()
    riderName?: string;

    @IsOptional()
    @IsString()
    riderPhone?: string;

    @IsOptional()
    @IsString()
    failureReason?: string;
}
