import { IsBoolean, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { ConversationState } from 'src/tenant-db/enums';

export class ConversationQueryDto {
    @IsOptional()
    @IsEnum(ConversationState)
    state?: ConversationState;

    @IsOptional()
    @IsString()
    branchId?: string;
}

export class UpdateConversationDto {
    @IsOptional()
    @IsBoolean()
    botPaused?: boolean;

    @IsOptional()
    @IsEnum(ConversationState)
    state?: ConversationState;

    @IsOptional()
    @IsUUID()
    humanOwnerId?: string | null;
}
