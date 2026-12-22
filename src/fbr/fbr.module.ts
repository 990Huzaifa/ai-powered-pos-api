import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Tenant } from 'src/master-db/entities/tenant.entity';
import { TenantModule } from 'src/master-db/entities/tenant-modules.entity';
import { TenantRuntimeModule } from 'src/tenant-db/tenant-runtime.module';
import { FbrClient } from './fbr-client';
import { FbrRetryCron } from './fbr-retry.cron';
import { FbrController } from './fbr.controller';
import { FbrService } from './fbr.service';

@Module({
    imports: [TypeOrmModule.forFeature([TenantModule, Tenant]), TenantRuntimeModule],
    controllers: [FbrController],
    providers: [FbrClient, FbrService, FbrRetryCron],
    exports: [FbrService],
})
export class FbrModule {}
