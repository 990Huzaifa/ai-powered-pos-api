import { ForbiddenException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { SalonBranch } from 'src/tenant-db/entities/salon-branch.entity';
import { SalonUserBranch } from 'src/tenant-db/entities/salon-user-branch.entity';
import { UserBranch } from 'src/tenant-db/entities/user-branch.entity';
import { User } from 'src/tenant-db/entities/user.entity';
import { BranchStatus } from 'src/tenant-db/enums';
import { isSalonDb } from '../salon/salon-db';

/** Roles that can work in every branch without explicit assignment. */
export const ALL_BRANCH_ROLES = ['SUPER_ADMIN', 'OWNER'];

export type BranchAccess = {
    isAdmin: boolean;
    /** null = every branch */
    branchIds: string[] | null;
};

export type BranchScope = {
    branch?: { id: string };
    access: BranchAccess;
};

export const isAllBranchRole = (role?: string | null) =>
    !!role && ALL_BRANCH_ROLES.includes(role);

export function assertBranchAllowed(access: BranchAccess, branchId?: string | null) {
    if (access.branchIds === null) return;
    if (!branchId || !access.branchIds.includes(branchId)) {
        throw new ForbiddenException('No access to this branch');
    }
}

/** Branch ids a list/stat query should be limited to. null = no limit. */
export function scopeBranchIds(
    branch: { id: string } | undefined,
    access: BranchAccess,
    requested?: string,
): string[] | null {
    if (requested === 'all') return access.branchIds;
    if (branch) return [branch.id];
    return access.branchIds;
}

export async function getUserWithBranches(
    db: DataSource,
    userId: string,
    withPermissions = true,
) {
    const user = await db.getRepository(User).findOne({
        where: { id: userId },
        relations: ['role', ...(withPermissions ? ['role.permissions'] : [])],
    });
    if (!user) return null;

    if (isSalonDb(db)) {
        const links = await db.getRepository(SalonUserBranch).find({
            where: { user: { id: userId } },
            relations: ['branch', 'branch.salon'],
        });
        user.userBranches = links as never;
        return user;
    }

    user.userBranches = await db.getRepository(UserBranch).find({
        where: { user: { id: userId } },
        relations: ['branch', 'branch.restaurant'],
    });
    return user;
}

export type AccessibleBranches = {
    isAdmin: boolean;
    branches: Array<Branch | SalonBranch>;
    defaultId: string | null;
};

/** Active branches a user may work in. Owners/super admins get all of them. */
export async function listAccessibleBranches(
    db: DataSource,
    user: User,
): Promise<AccessibleBranches> {
    const isAdmin = isAllBranchRole(user.role?.code);
    if (isSalonDb(db)) {
        if (isAdmin) {
            const branches = await db.getRepository(SalonBranch).find({
                where: { status: BranchStatus.ACTIVE },
                relations: ['salon'],
                order: { isDefault: 'DESC', createdAt: 'ASC' },
            });
            return { isAdmin, branches, defaultId: branches[0]?.id ?? null };
        }
        const links = ((user.userBranches ?? []) as unknown as SalonUserBranch[])
            .filter((link) => link.branch?.status === BranchStatus.ACTIVE)
            .sort(
                (a, b) =>
                    Number(b.isDefault) - Number(a.isDefault) ||
                    a.createdAt.getTime() - b.createdAt.getTime(),
            );
        return {
            isAdmin,
            branches: links.map((link) => link.branch),
            defaultId: links[0]?.branch.id ?? null,
        };
    }

    if (isAdmin) {
        const branches = await db.getRepository(Branch).find({
            where: { status: BranchStatus.ACTIVE },
            relations: ['restaurant'],
            order: { isDefault: 'DESC', createdAt: 'ASC' },
        });
        return { isAdmin, branches, defaultId: branches[0]?.id ?? null };
    }

    const links = (user.userBranches ?? [])
        .filter((link) => link.branch?.status === BranchStatus.ACTIVE)
        .sort(
            (a, b) =>
                Number(b.isDefault) - Number(a.isDefault) ||
                a.createdAt.getTime() - b.createdAt.getTime(),
        );
    return {
        isAdmin,
        branches: links.map((link) => link.branch),
        defaultId: links[0]?.branch.id ?? null,
    };
}

export async function findActiveBranches(db: DataSource, ids: string[]) {
    if (ids.length === 0) return [];
    if (isSalonDb(db)) {
        return db.getRepository(SalonBranch).find({
            where: { id: In(ids), status: BranchStatus.ACTIVE },
            relations: ['salon'],
        });
    }
    return db.getRepository(Branch).find({
        where: { id: In(ids), status: BranchStatus.ACTIVE },
        relations: ['restaurant'],
    });
}

export const toBranchView = (branch: Branch | SalonBranch) => {
    const salonBranch = branch as SalonBranch;
    const restaurantBranch = branch as Branch;
    return {
        id: branch.id,
        name: branch.name,
        code: branch.code,
        address: branch.address,
        contactPhone: branch.contactPhone,
        bankName: restaurantBranch.bankName ?? salonBranch.bankName,
        accountTitle: restaurantBranch.accountTitle ?? salonBranch.accountTitle,
        accountNumber: restaurantBranch.accountNumber ?? salonBranch.accountNumber,
        iban: restaurantBranch.iban ?? salonBranch.iban,
        paymentNote: restaurantBranch.paymentNote ?? salonBranch.paymentNote,
        status: branch.status,
        isDefault: branch.isDefault,
        restaurantId: restaurantBranch.restaurant?.id ?? salonBranch.salon?.id,
        restaurantName: restaurantBranch.restaurant?.name ?? salonBranch.salon?.name,
    };
};
