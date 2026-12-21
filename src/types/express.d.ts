import { DataSource } from 'typeorm';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { BranchAccess } from 'src/tenant/branches/branch-access';
import { TenantContext } from 'src/common/tenant/tenant-context';

declare global {
    namespace Express {
        interface Request {
            tenant?: TenantContext;
            tenantDb?: DataSource;
            branch?: Branch;
            branchAccess?: BranchAccess;
        }
    }
}

export {};
