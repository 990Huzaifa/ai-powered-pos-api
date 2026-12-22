import { DataSource } from 'typeorm';
import { SalonBranch } from '../../entities/salon-branch.entity';
import { SalonCustomer } from '../../entities/salon-customer.entity';
import { Salon } from '../../entities/salon.entity';
import { SalonUserBranch } from '../../entities/salon-user-branch.entity';
import { User } from '../../entities/user.entity';
import { seedSalonPermissions } from './permission.seed';
import { seedSalonRolePermissions } from './role-permission.seed';

export async function runSalonSeeders(dataSource: DataSource): Promise<void> {
    await seedSalonPermissions(dataSource);
    await seedSalonRolePermissions(dataSource);

    const salonRepo = dataSource.getRepository(Salon);
    let salon = await salonRepo.findOne({ where: { slug: 'main' } });
    if (!salon) {
        salon = await salonRepo.save(
            salonRepo.create({
                name: 'Main Salon',
                slug: 'main',
                address: '',
                isActive: true,
            }),
        );
    }

    const branchRepo = dataSource.getRepository(SalonBranch);
    let branch = await branchRepo.findOne({
        where: { salon: { id: salon.id }, isDefault: true },
        relations: ['salon'],
    });
    if (!branch) {
        branch = await branchRepo.save(
            branchRepo.create({
                salon,
                name: salon.name,
                code: 'MAIN',
                address: salon.address,
                isDefault: true,
            }),
        );
    }

    const customerRepo = dataSource.getRepository(SalonCustomer);
    const walkIn = await customerRepo.findOne({
        where: { salon: { id: salon.id }, phone: 'walkin' },
    });
    if (!walkIn) {
        await customerRepo.save(
            customerRepo.create({
                salon,
                displayName: 'Walk-in',
                phone: 'walkin',
                isWalkIn: true,
            }),
        );
    }

    const owners = await dataSource.getRepository(User).find({
        relations: ['role'],
    });
    const links = dataSource.getRepository(SalonUserBranch);
    for (const user of owners) {
        if (!['SUPER_ADMIN', 'OWNER'].includes(user.role?.code)) continue;
        const existing = await links.findOne({
            where: { user: { id: user.id }, branch: { id: branch.id } },
        });
        if (!existing) {
            await links.save(links.create({ user, branch, isDefault: true }));
        }
    }
}
