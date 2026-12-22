import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { Role } from '../../entities/role.entity';
import { User } from '../../entities/user.entity';

export const DEFAULT_OWNER = {
    email: 'owner@tenant.local',
    password: 'Owner@12345',
    fullName: 'Owner',
};

export async function seedTenantOwnerUser(dataSource: DataSource): Promise<void> {
    const userRepo = dataSource.getRepository(User);
    const roleRepo = dataSource.getRepository(Role);

    const ownerRole = await roleRepo.findOne({ where: { code: 'OWNER' } });
    if (!ownerRole) {
        console.log('OWNER role not found, skipping owner user');
        return;
    }

    const existing = await userRepo.findOne({
        where: { role: { id: ownerRole.id } },
    });
    if (existing) {
        console.log('Owner user already exists');
        return;
    }

    await userRepo.save(
        userRepo.create({
            email: DEFAULT_OWNER.email,
            fullName: DEFAULT_OWNER.fullName,
            passwordHash: await bcrypt.hash(DEFAULT_OWNER.password, 10),
            isActive: true,
            role: ownerRole,
        }),
    );
    console.log(`Owner user created: ${DEFAULT_OWNER.email}`);
}
