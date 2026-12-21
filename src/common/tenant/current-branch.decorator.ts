import {
    createParamDecorator,
    ExecutionContext,
    ForbiddenException,
} from '@nestjs/common';
import { Request } from 'express';
import { Branch } from 'src/tenant-db/entities/branch.entity';

/** Active branch from TenantBranchGuard. Throws unless `optional` is true. */
export const CurrentBranch = createParamDecorator(
    (optional: boolean | undefined, ctx: ExecutionContext): Branch => {
        const req = ctx.switchToHttp().getRequest<Request>();
        if (!req.branch && !optional) {
            throw new ForbiddenException('Active branch required');
        }
        return req.branch as Branch;
    },
);

export const CurrentBranchAccess = createParamDecorator(
    (_data: unknown, ctx: ExecutionContext) => {
        const req = ctx.switchToHttp().getRequest<Request>();
        if (!req.branchAccess) {
            throw new ForbiddenException('Branch access not resolved');
        }
        return req.branchAccess;
    },
);
