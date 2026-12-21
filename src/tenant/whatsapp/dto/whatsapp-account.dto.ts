import {
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUUID,
    Matches,
    MaxLength,
} from 'class-validator';

export class WhatsappAccountQueryDto {
    @IsOptional()
    @IsUUID()
    restaurantId?: string;

    @IsOptional()
    @IsUUID()
    branchId?: string;
}

/** Link a branch to a WAHA session (QR scanned in dashboard or via API). */
export class ConnectWhatsappDto {
    @IsUUID()
    branchId: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(32)
    displayPhone: string;

    /** WAHA session name. Defaults to branch_<id-without-dashes>. */
    @IsOptional()
    @IsString()
    @MaxLength(64)
    @Matches(/^[a-zA-Z0-9_-]+$/, {
        message: 'session must be letters, numbers, _ or -',
    })
    session?: string;
}

export class ReconnectWhatsappDto {}

/** Update display phone (and optional session) on an existing account. */
export class UpdateWhatsappDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(32)
    displayPhone: string;

    @IsOptional()
    @IsString()
    @MaxLength(64)
    @Matches(/^[a-zA-Z0-9_-]+$/, {
        message: 'session must be letters, numbers, _ or -',
    })
    session?: string;
}
