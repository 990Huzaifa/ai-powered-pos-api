import { DataSource } from 'typeorm';
import { Role } from '../../entities/role.entity';

export const TENANT_ROLES = [
    { code: 'SUPER_ADMIN', name: 'Super Admin' },
    { code: 'OWNER', name: 'Owner' },
    { code: 'MANAGER', name: 'Manager' },
    { code: 'STAFF', name: 'Staff' },
    { code: 'DELIVERY', name: 'Delivery' },
    { code: 'SUPPORT', name: 'Support' },
];

export async function seedTenantRoles(dataSource: DataSource): Promise<void> {
    const roleRepo = dataSource.getRepository(Role);

    console.log('Seeding tenant roles...');

    for (const roleData of TENANT_ROLES) {
        const existing = await roleRepo.findOne({
            where: { code: roleData.code },
        });

        if (!existing) {
            await roleRepo.save(roleRepo.create(roleData));
            console.log(`Role created: ${roleData.code}`);
        } else {
            console.log(`Role already exists: ${roleData.code}`);
        }
    }
}
