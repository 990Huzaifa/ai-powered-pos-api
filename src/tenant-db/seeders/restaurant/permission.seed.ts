import { DataSource } from 'typeorm';
import { Permission } from '../../entities/permission.entity';

export const TENANT_PERMISSIONS = [
    { code: 'MENU_READ', name: 'View menu' },
    { code: 'MENU_WRITE', name: 'Manage menu' },
    { code: 'ORDER_READ', name: 'View orders' },
    { code: 'ORDER_MANAGE', name: 'Manage orders' },
    { code: 'ORDER_DELETE', name: 'Delete orders' },
    { code: 'DELIVERY_MANAGE', name: 'Manage delivery' },
    { code: 'PAYMENT_READ', name: 'View payments' },
    { code: 'PAYMENT_REFUND', name: 'Refund payments' },
    { code: 'STAFF_MANAGE', name: 'Manage staff' },
    { code: 'WHATSAPP_MANAGE', name: 'Manage WhatsApp' },
    { code: 'CUSTOMER_READ', name: 'View customers' },
    { code: 'CONVERSATION_MANAGE', name: 'Manage conversations' },
    { code: 'BRANCH_READ', name: 'View branches' },
    { code: 'BRANCH_MANAGE', name: 'Manage branches' },
    { code: 'FBR_READ', name: 'View FBR sales tax' },
    { code: 'FBR_MANAGE', name: 'Manage FBR sales tax' },
];

export const TENANT_PERMISSION_CODES = TENANT_PERMISSIONS.map(
    (permission) => permission.code,
);

export async function seedTenantPermissions(
    dataSource: DataSource,
): Promise<void> {
    const repo = dataSource.getRepository(Permission);

    console.log('Seeding tenant permissions...');

    for (const permission of TENANT_PERMISSIONS) {
        const existing = await repo.findOne({
            where: { code: permission.code },
        });

        if (!existing) {
            await repo.save(repo.create(permission));
            console.log(`Permission created: ${permission.code}`);
        } else {
            console.log(`Permission already exists: ${permission.code}`);
        }
    }
}
