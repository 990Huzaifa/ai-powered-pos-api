import { DataSource } from 'typeorm';
import { Permission } from '../../entities/permission.entity';

export const SALON_PERMISSIONS = [
    { code: 'SERVICE_READ', name: 'View services' },
    { code: 'SERVICE_WRITE', name: 'Manage services' },
    { code: 'SERVICE_TOGGLE', name: 'Activate or deactivate services' },
    { code: 'APPOINTMENT_READ', name: 'View appointments' },
    { code: 'APPOINTMENT_MANAGE', name: 'Manage appointments' },
    { code: 'PAYMENT_READ', name: 'View payments' },
    { code: 'PAYMENT_MANAGE', name: 'Record payments' },
    { code: 'PAYMENT_REFUND', name: 'Refund payments' },
    { code: 'STAFF_MANAGE', name: 'Manage staff' },
    { code: 'CUSTOMER_READ', name: 'View customers' },
    { code: 'BRANCH_READ', name: 'View branches' },
    { code: 'BRANCH_MANAGE', name: 'Manage branches' },
    { code: 'WHATSAPP_MANAGE', name: 'Manage WhatsApp' },
    { code: 'CONVERSATION_MANAGE', name: 'Manage conversations' },
];

export const SALON_PERMISSION_CODES = SALON_PERMISSIONS.map((p) => p.code);

export async function seedSalonPermissions(dataSource: DataSource): Promise<void> {
    const repo = dataSource.getRepository(Permission);
    for (const permission of SALON_PERMISSIONS) {
        const existing = await repo.findOne({ where: { code: permission.code } });
        if (!existing) await repo.save(repo.create(permission));
    }
}
