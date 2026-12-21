import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { extname } from 'path';
import { DataSource, FindOptionsWhere, In } from 'typeorm';
import { S3Service } from 'src/common/s3/s3.service';
import { BranchMenuImage } from 'src/tenant-db/entities/branch-menu-image.entity';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { Restaurant } from 'src/tenant-db/entities/restaurant.entity';
import { User } from 'src/tenant-db/entities/user.entity';
import { BranchStatus } from 'src/tenant-db/enums';
import {
    assertBranchAllowed,
    BranchAccess,
    isAllBranchRole,
    toBranchView,
} from './branch-access';
import { assignUserToBranches } from './branch-identity';
import { CreateBranchDto, UpdateBranchDto } from './dto/branch.dto';

const MAX_MENU_IMAGES = 10;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const PRESIGN_TTL_SECONDS = 60 * 60 * 24 * 7;

@Injectable()
export class BranchesService {
    constructor(private readonly s3: S3Service) {}

    async list(db: DataSource, access: BranchAccess, restaurantId?: string) {
        const where: FindOptionsWhere<Branch> = {};
        if (restaurantId) where.restaurant = { id: restaurantId };
        if (access.branchIds) where.id = In(access.branchIds);
        const rows = await db.getRepository(Branch).find({
            where,
            relations: ['restaurant'],
            order: { name: 'ASC' },
        });
        return rows.map(toBranchView);
    }

    async get(db: DataSource, access: BranchAccess, id: string) {
        assertBranchAllowed(access, id);
        return toBranchView(await this.find(db, id));
    }

    async create(
        db: DataSource,
        dto: CreateBranchDto,
        actor: { userId: string; role?: string },
    ) {
        const restaurant = await db
            .getRepository(Restaurant)
            .findOne({ where: { id: dto.restaurantId } });
        if (!restaurant) throw new NotFoundException('Restaurant not found');

        const code = dto.code.trim().toUpperCase();
        await this.assertCodeFree(db, restaurant.id, code);

        const id = await db.transaction(async (manager) => {
            const repo = manager.getRepository(Branch);
            const branch = await repo.save(
                repo.create({
                    restaurant,
                    name: dto.name.trim(),
                    code,
                    address: dto.address?.trim() ?? '',
                    contactPhone: dto.contactPhone?.trim() || null,
                    bankName: dto.bankName?.trim() || null,
                    accountTitle: dto.accountTitle?.trim() || null,
                    accountNumber: dto.accountNumber?.trim() || null,
                    iban: dto.iban?.trim() || null,
                    paymentNote: dto.paymentNote?.trim() || null,
                    status: BranchStatus.ACTIVE,
                    isDefault: false,
                    settings: {},
                }),
            );
            // Creator keeps access (owners/super admins already see every branch).
            if (!isAllBranchRole(actor.role)) {
                const user = await manager
                    .getRepository(User)
                    .findOne({ where: { id: actor.userId } });
                if (user) await assignUserToBranches(manager, user, [branch]);
            }
            return branch.id;
        });
        return toBranchView(await this.find(db, id));
    }

    async update(
        db: DataSource,
        access: BranchAccess,
        id: string,
        dto: UpdateBranchDto,
    ) {
        assertBranchAllowed(access, id);
        const repo = db.getRepository(Branch);
        const branch = await this.find(db, id);

        if (dto.code !== undefined) {
            const code = dto.code.trim().toUpperCase();
            if (code !== branch.code) {
                await this.assertCodeFree(db, branch.restaurant.id, code);
                branch.code = code;
            }
        }
        if (dto.status !== undefined) {
            if (dto.status === BranchStatus.SUSPENDED && branch.isDefault) {
                throw new BadRequestException('Default branch cannot be suspended');
            }
            branch.status = dto.status;
        }
        if (dto.name !== undefined) branch.name = dto.name.trim();
        if (dto.address !== undefined) branch.address = dto.address.trim();
        if (dto.contactPhone !== undefined) {
            branch.contactPhone = dto.contactPhone?.trim() || null;
        }
        if (dto.bankName !== undefined) branch.bankName = dto.bankName?.trim() || null;
        if (dto.accountTitle !== undefined) {
            branch.accountTitle = dto.accountTitle?.trim() || null;
        }
        if (dto.accountNumber !== undefined) {
            branch.accountNumber = dto.accountNumber?.trim() || null;
        }
        if (dto.iban !== undefined) branch.iban = dto.iban?.trim() || null;
        if (dto.paymentNote !== undefined) {
            branch.paymentNote = dto.paymentNote?.trim() || null;
        }
        if (dto.settings !== undefined) branch.settings = dto.settings;

        await repo.save(branch);
        return toBranchView(await this.find(db, id));
    }

    async listMenuImages(db: DataSource, access: BranchAccess, branchId: string) {
        assertBranchAllowed(access, branchId);
        await this.find(db, branchId);
        const rows = await db.getRepository(BranchMenuImage).find({
            where: { branch: { id: branchId } },
            order: { sortOrder: 'ASC', createdAt: 'ASC' },
        });
        return Promise.all(rows.map((row) => this.toMenuImageView(row)));
    }

    async uploadMenuImage(
        db: DataSource,
        access: BranchAccess,
        tenantCode: string,
        branchId: string,
        file: Express.Multer.File,
    ) {
        assertBranchAllowed(access, branchId);
        await this.find(db, branchId);

        if (!file?.buffer?.length) {
            throw new BadRequestException('Image file is required');
        }
        if (!ALLOWED_MIME.has(file.mimetype)) {
            throw new BadRequestException('Only JPEG, PNG, WebP, or GIF images are allowed');
        }

        const repo = db.getRepository(BranchMenuImage);
        const count = await repo.count({ where: { branch: { id: branchId } } });
        if (count >= MAX_MENU_IMAGES) {
            throw new BadRequestException(`Maximum ${MAX_MENU_IMAGES} menu images per branch`);
        }

        const ext = this.safeExt(file.originalname, file.mimetype);
        const key = `tenants/${tenantCode}/branches/${branchId}/menu/${randomUUID()}${ext}`;
        await this.s3.uploadObject(key, file.buffer, file.mimetype);

        const maxSort = await repo
            .createQueryBuilder('img')
            .select('COALESCE(MAX(img.sortOrder), -1)', 'max')
            .where('img.branchId = :branchId', { branchId })
            .getRawOne<{ max: string }>();

        const saved = await repo.save(
            repo.create({
                branch: { id: branchId } as Branch,
                s3Key: key,
                mimeType: file.mimetype,
                originalName: file.originalname?.slice(0, 255) || null,
                sortOrder: Number(maxSort?.max ?? -1) + 1,
            }),
        );
        return this.toMenuImageView(saved);
    }

    async deleteMenuImage(
        db: DataSource,
        access: BranchAccess,
        branchId: string,
        imageId: string,
    ) {
        assertBranchAllowed(access, branchId);
        const repo = db.getRepository(BranchMenuImage);
        const image = await repo.findOne({
            where: { id: imageId, branch: { id: branchId } },
        });
        if (!image) throw new NotFoundException('Menu image not found');

        try {
            await this.s3.deleteObject(image.s3Key);
        } catch {
            // DB row still removed even if object is already gone.
        }
        await repo.remove(image);
        return { ok: true };
    }

    private async toMenuImageView(image: BranchMenuImage) {
        const url = await this.s3.getPresignedGetObjectUrl(
            image.s3Key,
            PRESIGN_TTL_SECONDS,
        );
        return {
            id: image.id,
            url,
            mimeType: image.mimeType,
            originalName: image.originalName,
            sortOrder: image.sortOrder,
            createdAt: image.createdAt,
        };
    }

    private safeExt(originalName: string | undefined, mimeType: string) {
        const fromName = originalName ? extname(originalName).toLowerCase() : '';
        if (fromName && /^\.(jpe?g|png|webp|gif)$/.test(fromName)) return fromName;
        if (mimeType === 'image/png') return '.png';
        if (mimeType === 'image/webp') return '.webp';
        if (mimeType === 'image/gif') return '.gif';
        return '.jpg';
    }

    private async find(db: DataSource, id: string) {
        const branch = await db
            .getRepository(Branch)
            .findOne({ where: { id }, relations: ['restaurant'] });
        if (!branch) throw new NotFoundException('Branch not found');
        return branch;
    }

    private async assertCodeFree(db: DataSource, restaurantId: string, code: string) {
        const exists = await db.getRepository(Branch).exists({
            where: { restaurant: { id: restaurantId }, code },
        });
        if (exists) throw new ConflictException('Branch code already in use');
    }
}
