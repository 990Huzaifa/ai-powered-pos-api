import { DataSource, In } from 'typeorm';
import { Permission } from '../../entities/permission.entity';
import { Role } from '../../entities/role.entity';
import { TENANT_PERMISSION_CODES } from './permission.seed';

const ROLE_PERMISSION_MAP: Record<string, string[]> = {
    SUPER_ADMIN: TENANT_PERMISSION_CODES,
    OWNER: TENANT_PERMISSION_CODES,
    MANAGER: TENANT_PERMISSION_CODES.filter((code) => code !== 'STAFF_MANAGE'),
    STAFF: [
        'MENU_READ',
        'ORDER_READ',
        'ORDER_MANAGE',
        'CUSTOMER_READ',
        'CONVERSATION_MANAGE',
    ],
    DELIVERY: ['ORDER_READ', 'DELIVERY_MANAGE'],
    SUPPORT: [
        'MENU_READ',
        'ORDER_READ',
        'CUSTOMER_READ',
        'CONVERSATION_MANAGE',
    ],
};

export async function seedTenantRolePermissions(
    dataSource: DataSource,
): Promise<void> {
    const roleRepo = dataSource.getRepository(Role);
    const permissionRepo = dataSource.getRepository(Permission);

    console.log('Seeding tenant role permissions...');

    for (const roleCode of Object.keys(ROLE_PERMISSION_MAP)) {
        const role = await roleRepo.findOne({
            where: { code: roleCode },
            relations: ['permissions'],
        });

        if (!role) {
            console.log(`Role not found: ${roleCode}`);
            continue;
        }

        role.permissions = await permissionRepo.find({
            where: { code: In(ROLE_PERMISSION_MAP[roleCode]) },
        });
        await roleRepo.save(role);
        console.log(`Permissions assigned to: ${roleCode}`);
    }
}
