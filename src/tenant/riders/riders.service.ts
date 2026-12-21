import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DataSource, FindOptionsWhere, In } from 'typeorm';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { Rider } from 'src/tenant-db/entities/rider.entity';
import { RiderStatus } from 'src/tenant-db/enums';
import {
    assertBranchAllowed,
    BranchAccess,
    BranchScope,
    scopeBranchIds,
} from '../branches/branch-access';
import { CreateRiderDto, RiderQueryDto, UpdateRiderDto } from './dto/riders.dto';

@Injectable()
export class RidersService {
    list(db: DataSource, q: RiderQueryDto, scope: BranchScope) {
        const branchIds = scopeBranchIds(scope.branch, scope.access, q.branchId);
        const where: FindOptionsWhere<Rider> = {};
        if (branchIds) where.branch = { id: In(branchIds) };
        if (q.availableOnly) {
            where.status = RiderStatus.AVAILABLE;
            where.isActive = true;
        } else if (q.status) {
            where.status = q.status;
        }

        return db.getRepository(Rider).find({
            where,
            relations: ['branch'],
            order: { fullName: 'ASC' },
        });
    }

    async get(db: DataSource, id: string, access: BranchAccess) {
        const rider = await db.getRepository(Rider).findOne({
            where: { id },
            relations: ['branch'],
        });
        if (!rider) throw new NotFoundException('Rider not found');
        assertBranchAllowed(access, rider.branch?.id);
        return rider;
    }

    async create(db: DataSource, dto: CreateRiderDto, access: BranchAccess) {
        assertBranchAllowed(access, dto.branchId);
        const branch = await db.getRepository(Branch).findOne({
            where: { id: dto.branchId },
        });
        if (!branch) throw new NotFoundException('Branch not found');

        const repo = db.getRepository(Rider);
        return repo.save(
            repo.create({
                branch,
                fullName: dto.fullName.trim(),
                phone: dto.phone?.trim() || null,
                status: dto.status ?? RiderStatus.AVAILABLE,
                isActive: dto.isActive ?? true,
            }),
        );
    }

    async update(
        db: DataSource,
        id: string,
        dto: UpdateRiderDto,
        access: BranchAccess,
    ) {
        const repo = db.getRepository(Rider);
        const rider = await repo.findOne({
            where: { id },
            relations: ['branch'],
        });
        if (!rider) throw new NotFoundException('Rider not found');
        assertBranchAllowed(access, rider.branch?.id);

        if (dto.fullName !== undefined) rider.fullName = dto.fullName.trim();
        if (dto.phone !== undefined) rider.phone = dto.phone?.trim() || null;
        if (dto.status !== undefined) rider.status = dto.status;
        if (dto.isActive !== undefined) {
            rider.isActive = dto.isActive;
            if (!dto.isActive) rider.status = RiderStatus.OFFLINE;
        }
        return repo.save(rider);
    }

    async remove(db: DataSource, id: string, access: BranchAccess) {
        const rider = await this.get(db, id, access);
        if (rider.status === RiderStatus.ON_ROUTE) {
            throw new BadRequestException('Rider is on a delivery');
        }
        rider.isActive = false;
        rider.status = RiderStatus.OFFLINE;
        await db.getRepository(Rider).save(rider);
        return { success: true };
    }
}
