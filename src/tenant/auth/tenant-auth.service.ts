import {
    ForbiddenException,
    Injectable,
    NotFoundException,
    UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, Repository } from 'typeorm';
import { PusherService } from 'src/common/pusher/pusher.service';
import { Tenant, TenantStatus } from 'src/master-db/entities/tenant.entity';
import { TenantDbConfig } from 'src/master-db/entities/tenant-db-config.entity';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { SalonBranch } from 'src/tenant-db/entities/salon-branch.entity';
import { User } from 'src/tenant-db/entities/user.entity';
import { TenantConnectionManager } from 'src/tenant-db/services/tenant-connection-manager.service';
import {
    getUserWithBranches,
    isAllBranchRole,
    listAccessibleBranches,
    toBranchView,
} from '../branches/branch-access';

export type TenantClaims = {
    userId: string;
    tenantId: string;
    tenantCode?: string;
    tenantName?: string;
    tenantSubdomain?: string;
    tenantStatus?: TenantStatus;
    branchId?: string | null;
};

type TokenTenant = Omit<TenantClaims, 'userId' | 'branchId'>;

@Injectable()
export class TenantAuthService {
    constructor(
        @InjectRepository(Tenant)
        private readonly tenantRepo: Repository<Tenant>,
        @InjectRepository(TenantDbConfig)
        private readonly dbConfigRepo: Repository<TenantDbConfig>,
        private readonly connections: TenantConnectionManager,
        private readonly jwt: JwtService,
        private readonly pusher: PusherService,
    ) {}

    async signin(
        email: string,
        password: string,
        tenantCode?: string,
        branchId?: string,
        subdomain?: string | null,
    ) {
        const code = tenantCode?.trim();
        const tenantName = subdomain?.trim().toLowerCase();
        const tenant = code
            ? await this.tenantRepo.findOne({
                  where: { code, isActive: true },
              })
            : tenantName
              ? await this.tenantRepo.findOne({
                    where: { name: tenantName, isActive: true },
                })
              : null;
        if (!tenant) throw new UnauthorizedException('Invalid credentials');
        if (tenant.status !== TenantStatus.PROVISIONED) {
            throw new ForbiddenException('Tenant is not available');
        }

        const dbConfig = await this.dbConfigRepo.findOne({
            where: { tenant: { id: tenant.id } },
        });
        if (!dbConfig) throw new ForbiddenException('Tenant is not available');

        const db = await this.connections.getConnection(tenant.id);
        const found = await db.getRepository(User).findOne({
            where: { email: email.trim().toLowerCase() },
            select: { id: true, passwordHash: true, isActive: true },
        });

        const ok = found && (await bcrypt.compare(password, found.passwordHash));
        if (!found || !ok) throw new UnauthorizedException('Invalid credentials');
        if (!found.isActive) throw new UnauthorizedException('User is inactive');

        const user = await getUserWithBranches(db, found.id);
        const { branches, defaultId } = await listAccessibleBranches(db, user);
        if (!isAllBranchRole(user.role.code) && branches.length === 0) {
            throw new ForbiddenException('No branch assigned to this user');
        }
        const active = this.pickActive(branches, defaultId, branchId);

        const access_token = await this.issueToken(
            user,
            {
                tenantId: tenant.id,
                tenantStatus: tenant.status,
                tenantCode: tenant.code,
                tenantSubdomain: tenant.name,
                tenantName: tenant.name,
            },
            active,
            branches,
        );

        return {
            access_token,
            user: this.publicUser(user),
            tenant: {
                id: tenant.id,
                code: tenant.code,
                name: tenant.name,
                email: tenant.email,
                industryType: tenant.industryType,
                status: tenant.status,
            },
            branches: branches.map(toBranchView),
            activeBranch: active ? toBranchView(active) : null,
        };
    }

    async switchBranch(db: DataSource, claims: TenantClaims, branchId: string) {
        const user = await getUserWithBranches(db, claims.userId);
        if (!user || !user.isActive) {
            throw new UnauthorizedException('User is inactive');
        }
        const { branches } = await listAccessibleBranches(db, user);
        const active = branches.find((b) => b.id === branchId);
        if (!active) throw new ForbiddenException('No access to this branch');

        const access_token = await this.issueToken(
            user,
            {
                tenantId: claims.tenantId,
                tenantStatus: claims.tenantStatus,
                tenantCode: claims.tenantCode,
                tenantSubdomain: claims.tenantSubdomain,
                tenantName: claims.tenantName,
            },
            active,
            branches,
        );
        return {
            access_token,
            branches: branches.map(toBranchView),
            activeBranch: toBranchView(active),
        };
    }

    async me(db: DataSource, claims: TenantClaims) {
        const user = await getUserWithBranches(db, claims.userId);
        if (!user) throw new NotFoundException('User not found');

        const { branches, defaultId } = await listAccessibleBranches(db, user);
        const active = this.pickActive(branches, defaultId, claims.branchId, true);

        const tenant = await this.tenantRepo.findOne({ where: { id: claims.tenantId } });

        return {
            ...this.publicUser(user),
            tenant: {
                id: claims.tenantId,
                code: tenant?.code ?? claims.tenantCode,
                name: tenant?.name ?? claims.tenantName,
                email: tenant?.email,
                industryType: tenant?.industryType,
                status: tenant?.status ?? claims.tenantStatus,
            },
            branches: branches.map(toBranchView),
            activeBranch: active ? toBranchView(active) : null,
        };
    }

    authorizePusher(
        userId: string,
        tenantId: string,
        socketId: string,
        channel: string,
    ) {
        const allowed =
            channel === `private-tenant-user-${userId}` ||
            channel === `private-tenant-${tenantId}-inbox`;
        if (!allowed) {
            throw new ForbiddenException('Unauthorized channel');
        }
        return this.pusher.authorizeChannel(socketId, channel);
    }

    private pickActive(
        branches: Array<Branch | SalonBranch>,
        defaultId: string | null,
        requestedId?: string | null,
        lenient = false,
    ): Branch | SalonBranch | null {
        if (requestedId) {
            const match = branches.find((b) => b.id === requestedId);
            if (match) return match;
            if (!lenient) throw new ForbiddenException('No access to this branch');
        }
        return branches.find((b) => b.id === defaultId) ?? branches[0] ?? null;
    }

    private publicUser(user: User) {
        const { passwordHash: _hash, userBranches: _links, ...safeUser } = user;
        return {
            ...safeUser,
            role: {
                id: user.role.id,
                code: user.role.code,
                name: user.role.name,
                permissions: (user.role.permissions ?? []).map((p) => ({
                    id: p.id,
                    code: p.code,
                    name: p.name,
                })),
            },
        };
    }

    private issueToken(
        user: User,
        tenant: TokenTenant,
        active: Branch | SalonBranch | null,
        allowed: Array<Branch | SalonBranch>,
    ) {
        return this.jwt.signAsync({
            sub: user.id,
            userId: user.id,
            role: user.role.code,
            type: 'tenant',
            ...tenant,
            branchId: active?.id ?? null,
            branchIds: allowed.map((b) => b.id),
        });
    }
}
