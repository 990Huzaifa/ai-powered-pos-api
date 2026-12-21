import { IsEnum } from 'class-validator';
import { IndustryType } from 'src/master-db/entities/tenant.entity';

export class UpdateTenantDto {
    @IsEnum(IndustryType)
    industryType: IndustryType;
}
