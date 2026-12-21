import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Restaurant } from 'src/tenant-db/entities/restaurant.entity';
import { RestaurantHour } from 'src/tenant-db/entities/restaurant-hour.entity';
import { allBranchUsers, assignUserToBranches, ensureDefaultBranch } from '../branches/branch-identity';
import { ensureWalkInCustomer } from '../customers/customer-identity';
import {
    CreateRestaurantDto,
    SetRestaurantHoursDto,
    UpdateRestaurantDto,
} from './dto/restaurant.dto';

@Injectable()
export class RestaurantsService {
    list(db: DataSource) {
        return db.getRepository(Restaurant).find({ order: { name: 'ASC' } });
    }

    async get(db: DataSource, id: string) {
        const restaurant = await db
            .getRepository(Restaurant)
            .findOne({ where: { id } });
        if (!restaurant) throw new NotFoundException('Restaurant not found');
        return restaurant;
    }

    async create(db: DataSource, dto: CreateRestaurantDto) {
        const repo = db.getRepository(Restaurant);
        await this.assertSlugFree(db, dto.slug);
        const restaurant = await repo.save(
            repo.create({
                name: dto.name,
                slug: dto.slug,
                address: dto.address ?? '',
                contactPhone: dto.contactPhone ?? null,
                settings: dto.settings ?? {},
            }),
        );
        await ensureWalkInCustomer(db.manager, restaurant);
        const branch = await ensureDefaultBranch(db.manager, restaurant);
        for (const user of await allBranchUsers(db.manager)) {
            await assignUserToBranches(db.manager, user, [branch]);
        }
        return restaurant;
    }

    async update(db: DataSource, id: string, dto: UpdateRestaurantDto) {
        const repo = db.getRepository(Restaurant);
        const restaurant = await this.get(db, id);
        if (dto.slug && dto.slug !== restaurant.slug) {
            await this.assertSlugFree(db, dto.slug);
        }
        Object.assign(restaurant, dto);
        return repo.save(restaurant);
    }

    async getHours(db: DataSource, id: string) {
        await this.get(db, id);
        return db.getRepository(RestaurantHour).find({
            where: { restaurant: { id } },
            order: { weekday: 'ASC' },
        });
    }

    async setHours(db: DataSource, id: string, dto: SetRestaurantHoursDto) {
        const restaurant = await this.get(db, id);
        const days = dto.hours.map((h) => h.weekday);
        if (new Set(days).size !== days.length) {
            throw new BadRequestException('Duplicate weekday');
        }

        await db.transaction(async (manager) => {
            const repo = manager.getRepository(RestaurantHour);
            await repo.delete({ restaurant: { id } });
            await repo.save(
                dto.hours.map((h) => repo.create({ ...h, restaurant })),
            );
        });
        return this.getHours(db, id);
    }

    private async assertSlugFree(db: DataSource, slug: string) {
        const exists = await db
            .getRepository(Restaurant)
            .exists({ where: { slug } });
        if (exists) throw new ConflictException('Slug already in use');
    }
}
