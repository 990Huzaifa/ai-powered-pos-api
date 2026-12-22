import { DataSource } from 'typeorm';
import { seedTenantOwnerUser } from './owner-user.seed';
import { seedTenantRoles } from './role.seed';

export async function runCommonSeeders(dataSource: DataSource): Promise<void> {
    await seedTenantRoles(dataSource);
    await seedTenantOwnerUser(dataSource);
}
