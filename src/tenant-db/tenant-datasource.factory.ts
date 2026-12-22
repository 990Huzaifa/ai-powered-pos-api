import { DataSource } from 'typeorm';
import { IndustryType } from '../master-db/entities/tenant.entity';
import { getTenantEntities, getTenantMigrations } from './tenant-schema';

export function createTenantDataSource(
    host: string,
    port: number,
    username: string,
    password: string,
    database: string,
    name?: string,
    industry?: IndustryType | string | null,
) {
    return new DataSource({
        name: name ?? `tenant-${database}`,
        type: 'postgres',
        host,
        port,
        username,
        password,
        database,
        entities: getTenantEntities(industry),
        migrations: getTenantMigrations(industry),
        synchronize: false,
        migrationsTransactionMode: 'each',
    });
}

export function TenantDataSource(
    host: string,
    port: number,
    username: string,
    password: string,
    database: string,
    industry?: IndustryType | string | null,
) {
    return createTenantDataSource(
        host,
        port,
        username,
        password,
        database,
        `tenant-ops-${database}-${Date.now()}`,
        industry,
    );
}
