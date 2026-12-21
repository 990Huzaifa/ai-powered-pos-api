import { DataSource } from 'typeorm';
import { seedTenantPermissions } from './permission.seed';
import { seedTenantRolePermissions } from './role-permission.seed';
import { seedTenantRoles } from './role.seed';
import { seedTenantOwnerUser } from './owner-user.seed';
import { seedWalkInCustomers } from './walk-in-customer.seed';
import { seedUserBranches } from './user-branch.seed';

export async function runTenantSeeders(dataSource: DataSource): Promise<void> {
    await seedTenantRoles(dataSource);
    await seedTenantPermissions(dataSource);
    await seedTenantRolePermissions(dataSource);
    await seedTenantOwnerUser(dataSource);
    await seedWalkInCustomers(dataSource);
    await seedUserBranches(dataSource);
}

