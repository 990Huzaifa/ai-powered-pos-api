import { DataSource } from 'typeorm';
import { seedTenantPermissions } from './permission.seed';
import { seedTenantRolePermissions } from './role-permission.seed';
import { seedUserBranches } from './user-branch.seed';
import { seedWalkInCustomers } from './walk-in-customer.seed';

export async function runRestaurantSeeders(
    dataSource: DataSource,
): Promise<void> {
    await seedTenantPermissions(dataSource);
    await seedTenantRolePermissions(dataSource);
    await seedWalkInCustomers(dataSource);
    await seedUserBranches(dataSource);
}
