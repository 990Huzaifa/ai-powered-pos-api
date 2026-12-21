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
import { UserBranch } from 'src/tenant-db/entities/user-branch.entity';
import { User } from 'src/tenant-db/entities/user.entity';
import { isAllBranchRole } from '../branches/branch-access';
import { CreateStaffDto, UpdateStaffDto } from './dto/staff.dto';

const toPublic = ({ passwordHash: _hash, userBranches, ...user }: User) => ({
    ...user,
    branches: (userBranches ?? [])
        .filter((link) => link.branch)
        .map((link) => ({
            id: link.branch.id,
            name: link.branch.name,
            code: link.branch.code,
            restaurantId: link.branch.restaurant?.id,
            isDefault: link.isDefault,
        })),
});

const USER_RELATIONS = [
    'role',
    'userBranches',
    'userBranches.branch',
    'userBranches.branch.restaurant',
];

@Injectable()
export class StaffService {
    async list(db: DataSource) {
        const users = await db.getRepository(User).find({
            relations: USER_RELATIONS,
            order: { createdAt: 'ASC' },
        });
        return users.map(toPublic);
    }

    async create(db: DataSource, dto: CreateStaffDto) {
        const email = dto.email.trim().toLowerCase();
        if (await db.getRepository(User).exists({ where: { email } })) {
            throw new ConflictException('Email already in use');
        }
        const role = await this.assignableRole(db, dto.roleCode);

        const id = await db.transaction(async (manager) => {
            const branches = await this.resolveBranches(manager, dto.branchIds, role);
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
            await this.setBranches(manager, saved, branches);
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
            let branches: Branch[] | null = null;
            if (dto.branchIds !== undefined) {
                branches = await this.resolveBranches(manager, dto.branchIds, user.role);
            } else if (
                dto.roleCode &&
                !isAllBranchRole(user.role.code) &&
                !(await manager
                    .getRepository(UserBranch)
                    .exists({ where: { user: { id } } }))
            ) {
                throw new BadRequestException('Assign at least one branch');
            }
            await manager.getRepository(User).save(user);
            if (branches) await this.setBranches(manager, user, branches);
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
        const user = await db.getRepository(User).findOne({
            where: { id },
            relations: USER_RELATIONS,
        });
        if (!user) throw new NotFoundException('User not found');
        return toPublic(user);
    }

    /** Omitted ids = default branch of every restaurant. Owners/super admins may have none. */
    private async resolveBranches(
        manager: EntityManager,
        branchIds: string[] | undefined,
        role: Role,
    ): Promise<Branch[]> {
        const repo = manager.getRepository(Branch);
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
        // keep requested order so the first one becomes the default
        return branchIds.map((id) => branches.find((b) => b.id === id)!);
    }

    private async setBranches(manager: EntityManager, user: User, branches: Branch[]) {
        const links = manager.getRepository(UserBranch);
        await links.delete({ user: { id: user.id } });
        if (branches.length === 0) return;
        await links.save(
            branches.map((branch, index) =>
                links.create({ user, branch, isDefault: index === 0 }),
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
