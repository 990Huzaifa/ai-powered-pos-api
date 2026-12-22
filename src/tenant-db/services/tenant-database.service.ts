import { Injectable } from '@nestjs/common';
import { IndustryType } from 'src/master-db/entities/tenant.entity';
import { runTenantSeeders as executeTenantSeeders } from '../seeders/run-tenant-seeders';
import { TenantDataSource } from '../tenant-datasource.factory';

@Injectable()
export class TenantDatabaseService {
    async runMigrations(
        host: string,
        port: number,
        username: string,
        password: string,
        database: string,
        industry?: IndustryType | string | null,
    ): Promise<string[]> {
        const dataSource = TenantDataSource(
            host,
            port,
            username,
            password,
            database,
            industry,
        );

        await dataSource.initialize();
        try {
            const executed = await dataSource.runMigrations();
            return executed.map((migration) => migration.name);
        } finally {
            if (dataSource.isInitialized) {
                await dataSource.destroy();
            }
        }
    }

    async runTenantSeeders(
        host: string,
        port: number,
        username: string,
        password: string,
        database: string,
        industry?: IndustryType | string | null,
    ): Promise<void> {
        const dataSource = TenantDataSource(
            host,
            port,
            username,
            password,
            database,
            industry,
        );

        await dataSource.initialize();
        try {
            await executeTenantSeeders(dataSource, industry);
        } finally {
            if (dataSource.isInitialized) {
                await dataSource.destroy();
            }
        }
    }
}
