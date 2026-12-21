import { DataSource, EntityManager } from 'typeorm';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { Restaurant } from 'src/tenant-db/entities/restaurant.entity';
import { UserBranch } from 'src/tenant-db/entities/user-branch.entity';
import { User } from 'src/tenant-db/entities/user.entity';
import { ALL_BRANCH_ROLES } from './branch-access';

export const DEFAULT_BRANCH_CODE = 'MAIN';

type Store = DataSource | EntityManager;

export async function ensureDefaultBranch(
    store: Store,
    restaurant: Restaurant,
): Promise<Branch> {
    const branches = store.getRepository(Branch);
    const existing = await branches.findOne({
        where: { restaurant: { id: restaurant.id }, isDefault: true },
    });
    if (existing) return existing;

    const main = await branches.findOne({
        where: { restaurant: { id: restaurant.id }, code: DEFAULT_BRANCH_CODE },
    });
    if (main) {
        main.isDefault = true;
        return branches.save(main);
    }

    return branches.save(
        branches.create({
            restaurant,
            name: restaurant.name,
            code: DEFAULT_BRANCH_CODE,
            address: restaurant.address ?? '',
            contactPhone: restaurant.contactPhone ?? null,
            isDefault: true,
            settings: {},
        }),
    );
}

/** Adds missing user-branch links; never removes or changes existing ones. */
export async function assignUserToBranches(
    store: Store,
    user: User,
    branches: Branch[],
): Promise<void> {
    if (branches.length === 0) return;
    const links = store.getRepository(UserBranch);
    const existing = await links.find({
        where: { user: { id: user.id } },
        relations: ['branch'],
    });
    const have = new Set(existing.map((link) => link.branch.id));
    let hasDefault = existing.some((link) => link.isDefault);

    for (const branch of branches) {
        if (have.has(branch.id)) continue;
        await links.save(
            links.create({ user, branch, isDefault: !hasDefault }),
        );
        hasDefault = true;
    }
}
export async function allBranchUsers(store: Store): Promise<User[]> {
    return store
        .getRepository(User)
        .createQueryBuilder('u')
        .innerJoinAndSelect('u.role', 'r')
        .where('r.code IN (:...codes)', { codes: ALL_BRANCH_ROLES })
        .getMany();
}
