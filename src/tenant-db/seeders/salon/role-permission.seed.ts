import { DataSource, In } from 'typeorm';
import { Permission } from '../../entities/permission.entity';
import { Role } from '../../entities/role.entity';
import { SALON_PERMISSION_CODES } from './permission.seed';

const ROLE_PERMISSION_MAP: Record<string, string[]> = {
    SUPER_ADMIN: SALON_PERMISSION_CODES,
    OWNER: SALON_PERMISSION_CODES,
    MANAGER: SALON_PERMISSION_CODES.filter((code) => code !== 'STAFF_MANAGE'),
    STAFF: [
        'SERVICE_READ',
        'APPOINTMENT_READ',
        'APPOINTMENT_MANAGE',
        'CUSTOMER_READ',
        'CONVERSATION_MANAGE',
        'PAYMENT_READ',
        'PAYMENT_MANAGE',
    ],
    SUPPORT: ['SERVICE_READ', 'APPOINTMENT_READ', 'CUSTOMER_READ', 'CONVERSATION_MANAGE'],
};

export async function seedSalonRolePermissions(dataSource: DataSource): Promise<void> {
    const roleRepo = dataSource.getRepository(Role);
    const permissionRepo = dataSource.getRepository(Permission);

    for (const roleCode of Object.keys(ROLE_PERMISSION_MAP)) {
        const role = await roleRepo.findOne({
            where: { code: roleCode },
            relations: ['permissions'],
        });
        if (!role) continue;
        role.permissions = await permissionRepo.find({
            where: { code: In(ROLE_PERMISSION_MAP[roleCode]) },
        });
        await roleRepo.save(role);
    }
}
