import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { DataSource, EntityManager, In } from 'typeorm';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { Role } from 'src/tenant-db/entities/role.entity';
import { SalonBranch } from 'src/tenant-db/entities/salon-branch.entity';
import { SalonUserBranch } from 'src/tenant-db/entities/salon-user-branch.entity';
import { UserBranch } from 'src/tenant-db/entities/user-branch.entity';
import { User } from 'src/tenant-db/entities/user.entity';
import { getUserWithBranches, isAllBranchRole } from '../branches/branch-access';
import { isSalonDb } from '../salon/salon-db';
import { CreateStaffDto, UpdateStaffDto } from './dto/staff.dto';

const toPublic = (user: User) => {
    const { passwordHash: _hash, userBranches, ...rest } = user;
    return {
        ...rest,
        branches: (userBranches ?? [])
            .filter((link) => link.branch)
            .map((link) => ({
                id: link.branch.id,
                name: link.branch.name,
                code: link.branch.code,
                restaurantId:
                    (link.branch as Branch).restaurant?.id ??
                    (link.branch as unknown as SalonBranch).salon?.id,
                isDefault: link.isDefault,
            })),
    };
};

@Injectable()
export class StaffService {
    async list(db: DataSource) {
        const users = await db.getRepository(User).find({
            relations: ['role'],
            order: { createdAt: 'ASC' },
        });
        const withBranches = await Promise.all(
            users.map((user) => getUserWithBranches(db, user.id, false)),
        );
        return withBranches.filter(Boolean).map((user) => toPublic(user!));
    }

    async create(db: DataSource, dto: CreateStaffDto) {
        const email = dto.email.trim().toLowerCase();
        if (await db.getRepository(User).exists({ where: { email } })) {
            throw new ConflictException('Email already in use');
        }
        const role = await this.assignableRole(db, dto.roleCode);

        const id = await db.transaction(async (manager) => {
            const branches = await this.resolveBranches(manager, db, dto.branchIds, role);
            const repo = manager.getRepository(User);
            const saved = await repo.save(
                repo.create({
                    email,
                    fullName: dto.fullName.trim(),
                    passwordHash: await bcrypt.hash(dto.password, 10),
                    isActive: true,
                    role,
                }),
            );
            await this.setBranches(manager, db, saved, branches);
            return saved.id;
        });
        return this.findPublic(db, id);
    }

    async update(db: DataSource, id: string, dto: UpdateStaffDto, actorId: string) {
        const repo = db.getRepository(User);
        const user = await repo.findOne({ where: { id }, relations: ['role'] });
        if (!user) throw new NotFoundException('User not found');

        if (id === actorId && dto.isActive === false) {
            throw new BadRequestException('You cannot deactivate yourself');
        }
        if (dto.fullName) user.fullName = dto.fullName.trim();
        if (dto.isActive !== undefined) user.isActive = dto.isActive;
        if (dto.roleCode && dto.roleCode !== user.role.code) {
            if (id === actorId) {
                throw new BadRequestException('You cannot change your own role');
            }
            user.role = await this.assignableRole(db, dto.roleCode);
        }
        if (dto.password) user.passwordHash = await bcrypt.hash(dto.password, 10);

        await db.transaction(async (manager) => {
            let branches: Array<Branch | SalonBranch> | null = null;
            if (dto.branchIds !== undefined) {
                branches = await this.resolveBranches(manager, db, dto.branchIds, user.role);
            } else if (
                dto.roleCode &&
                !isAllBranchRole(user.role.code) &&
                !(await this.hasBranchLink(manager, db, id))
            ) {
                throw new BadRequestException('Assign at least one branch');
            }
            await manager.getRepository(User).save(user);
            if (branches) await this.setBranches(manager, db, user, branches);
        });
        return this.findPublic(db, id);
    }

    listRoles(db: DataSource) {
        return db.getRepository(Role).find({
            relations: ['permissions'],
            order: { name: 'ASC' },
        });
    }

    private async findPublic(db: DataSource, id: string) {
        const user = await getUserWithBranches(db, id, false);
        if (!user) throw new NotFoundException('User not found');
        return toPublic(user);
    }

    private async hasBranchLink(manager: EntityManager, db: DataSource, userId: string) {
        if (isSalonDb(db)) {
            return manager.getRepository(SalonUserBranch).exists({
                where: { user: { id: userId } },
            });
        }
        return manager.getRepository(UserBranch).exists({
            where: { user: { id: userId } },
        });
    }

    private async resolveBranches(
        manager: EntityManager,
        db: DataSource,
        branchIds: string[] | undefined,
        role: Role,
    ): Promise<Array<Branch | SalonBranch>> {
        const salon = isSalonDb(db);
        const repo = salon
            ? manager.getRepository(SalonBranch)
            : manager.getRepository(Branch);
        if (branchIds === undefined) {
            const defaults = await repo.find({ where: { isDefault: true } });
            if (defaults.length === 0 && !isAllBranchRole(role.code)) {
                throw new BadRequestException('Assign at least one branch');
            }
            return defaults;
        }
        const branches = branchIds.length
            ? await repo.find({ where: { id: In(branchIds) } })
            : [];
        if (branches.length !== branchIds.length) {
            throw new BadRequestException('Invalid branch');
        }
        if (branches.length === 0 && !isAllBranchRole(role.code)) {
            throw new BadRequestException('Assign at least one branch');
        }
        return branchIds.map((id) => branches.find((b) => b.id === id)!);
    }

    private async setBranches(
        manager: EntityManager,
        db: DataSource,
        user: User,
        branches: Array<Branch | SalonBranch>,
    ) {
        if (isSalonDb(db)) {
            const links = manager.getRepository(SalonUserBranch);
            await links.delete({ user: { id: user.id } });
            if (branches.length === 0) return;
            await links.save(
                branches.map((branch, index) =>
                    links.create({
                        user,
                        branch: branch as SalonBranch,
                        isDefault: index === 0,
                    }),
                ),
            );
            return;
        }
        const links = manager.getRepository(UserBranch);
        await links.delete({ user: { id: user.id } });
        if (branches.length === 0) return;
        await links.save(
            branches.map((branch, index) =>
                links.create({
                    user,
                    branch: branch as Branch,
                    isDefault: index === 0,
                }),
            ),
        );
    }

    private async assignableRole(db: DataSource, code: string) {
        const role = await db.getRepository(Role).findOne({
            where: { code: code.toUpperCase(), isActive: true },
        });
        if (!role) throw new BadRequestException('Invalid role');
        if (role.code === 'SUPER_ADMIN') {
            throw new BadRequestException('Role cannot be assigned');
        }
        return role;
    }
}
