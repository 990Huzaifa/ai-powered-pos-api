import { DataSource } from 'typeorm';
import { IndustryType } from 'src/master-db/entities/tenant.entity';
import { resolveTenantSchemaIndustry } from '../tenant-schema';
import { seedTenantOwnerUser } from './common/owner-user.seed';
import { seedTenantRoles } from './common/role.seed';
import { seedTenantPermissions } from './restaurant/permission.seed';
import { seedTenantRolePermissions } from './restaurant/role-permission.seed';
import { seedUserBranches } from './restaurant/user-branch.seed';
import { seedWalkInCustomers } from './restaurant/walk-in-customer.seed';
import { runClinicSeeders } from './clinic';
import { runSalonSeeders } from './salon';

export async function runTenantSeeders(
    dataSource: DataSource,
    industry?: IndustryType | string | null,
): Promise<void> {
    await seedTenantRoles(dataSource);

    const schemaIndustry = resolveTenantSchemaIndustry(industry);
    if (schemaIndustry === IndustryType.SALOON) {
        await seedTenantOwnerUser(dataSource);
        await runSalonSeeders(dataSource);
        return;
    }
    if (schemaIndustry === IndustryType.CLINIC) {
        await runClinicSeeders(dataSource);
        await seedTenantOwnerUser(dataSource);
        return;
    }

    await seedTenantPermissions(dataSource);
    await seedTenantRolePermissions(dataSource);
    await seedTenantOwnerUser(dataSource);
    await seedWalkInCustomers(dataSource);
    await seedUserBranches(dataSource);
}
