import { DataSource } from 'typeorm';
import { tenantEntities } from './entities';
import { tenantMigrations } from './migrations';

export function createTenantDataSource(
    host: string,
    port: number,
    username: string,
    password: string,
    database: string,
    name?: string,
) {
    return new DataSource({
        name: name ?? `tenant-${database}`,
        type: 'postgres',
        host,
        port,
        username,
        password,
        database,
        entities: tenantEntities,
        migrations: tenantMigrations,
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
) {
    return createTenantDataSource(
        host,
        port,
        username,
        password,
        database,
        `tenant-ops-${database}-${Date.now()}`,
    );
}
