import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
} from '@nestjs/common';
import { Request } from 'express';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { SalonBranch } from 'src/tenant-db/entities/salon-branch.entity';
import { BranchStatus } from 'src/tenant-db/enums';
import {
    getUserWithBranches,
    isAllBranchRole,
    listAccessibleBranches,
} from 'src/tenant/branches/branch-access';
import { isSalonDb } from 'src/tenant/salon/salon-db';

const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TenantBranchGuard implements CanActivate {
    async canActivate(context: ExecutionContext): Promise<boolean> {
        const req = context.switchToHttp().getRequest<Request>();
        const claims = req.user as
            | { userId?: string; branchId?: string | null }
            | undefined;
        const db = req.tenantDb;
        if (!claims?.userId || !db) {
            throw new ForbiddenException('Tenant context missing');
        }

        const user = await getUserWithBranches(db, claims.userId, false);
        if (!user || !user.isActive) {
            throw new ForbiddenException('User is not available');
        }

        const override = this.override(req);
        const requested = override ?? claims.branchId ?? undefined;
        const salon = isSalonDb(db);

        if (isAllBranchRole(user.role?.code)) {
            let branch: Branch | SalonBranch | null = requested
                ? salon
                    ? await db.getRepository(SalonBranch).findOne({
                          where: { id: requested, status: BranchStatus.ACTIVE },
                          relations: ['salon'],
                      })
                    : await db.getRepository(Branch).findOne({
                          where: { id: requested, status: BranchStatus.ACTIVE },
                          relations: ['restaurant'],
                      })
                : null;
            if (requested && !branch) {
                if (override) throw new ForbiddenException('Branch not available');
            }
            if (!branch) {
                branch = (await listAccessibleBranches(db, user)).branches[0] ?? null;
            }
            req.branch = (branch ?? undefined) as Branch;
            req.branchAccess = { isAdmin: true, branchIds: null };
            return true;
        }

        const { branches } = await listAccessibleBranches(db, user);
        const ids = branches.map((b) => b.id);
        if (ids.length === 0) {
            throw new ForbiddenException('No branch assigned');
        }
        let branch: Branch | SalonBranch | undefined;
        if (requested) {
            branch = branches.find((b) => b.id === requested);
            if (!branch) throw new ForbiddenException('No access to this branch');
        } else {
            branch = branches[0];
        }
        req.branch = branch as Branch;
        req.branchAccess = { isAdmin: false, branchIds: ids };
        return true;
    }

    private override(req: Request): string | null {
        const header = req.headers['x-branch-id'];
        const raw =
            (Array.isArray(header) ? header[0] : header) ??
            (typeof req.query?.branchId === 'string' ? req.query.branchId : null);
        return raw && UUID_RE.test(raw) ? raw : null;
    }
}
