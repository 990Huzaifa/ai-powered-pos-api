import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { DeliveryZone } from 'src/tenant-db/entities/delivery-zone.entity';
import { Restaurant } from 'src/tenant-db/entities/restaurant.entity';
import { normalizeCircleRules, parseCircleRules } from './delivery-zone-rules';
import {
    CreateDeliveryZoneDto,
    DeliveryZoneQueryDto,
    UpdateDeliveryZoneDto,
} from './dto/delivery-zone.dto';

@Injectable()
export class DeliveryService {
    list(db: DataSource, q: DeliveryZoneQueryDto) {
        return db.getRepository(DeliveryZone).find({
            where: q.restaurantId ? { restaurant: { id: q.restaurantId } } : {},
            order: { name: 'ASC' },
        });
    }

    async create(db: DataSource, dto: CreateDeliveryZoneDto) {
        const restaurant = await db
            .getRepository(Restaurant)
            .findOne({ where: { id: dto.restaurantId } });
        if (!restaurant) throw new NotFoundException('Restaurant not found');
        this.assertCircle(dto.rules);

        const repo = db.getRepository(DeliveryZone);
        return repo.save(
            repo.create({
                restaurant,
                name: dto.name,
                fee: dto.fee,
                minimumOrder: dto.minimumOrder ?? '0',
                etaMinutes: dto.etaMinutes ?? 30,
                rules: normalizeCircleRules({ ...dto.rules }),
                active: dto.active ?? true,
            }),
        );
    }

    async update(db: DataSource, id: string, dto: UpdateDeliveryZoneDto) {
        const repo = db.getRepository(DeliveryZone);
        const zone = await repo.findOne({ where: { id } });
        if (!zone) throw new NotFoundException('Delivery zone not found');
        if (dto.rules !== undefined) this.assertCircle(dto.rules);
        Object.assign(zone, {
            ...dto,
            ...(dto.rules !== undefined
                ? { rules: normalizeCircleRules({ ...dto.rules }) }
                : {}),
        });
        return repo.save(zone);
    }

    private assertCircle(rules: CreateDeliveryZoneDto['rules'] | undefined) {
        if (!rules) {
            throw new BadRequestException('Map pin and radius are required');
        }
        if (!parseCircleRules({ ...rules })) {
            throw new BadRequestException('Invalid delivery zone circle');
        }
    }

    async remove(db: DataSource, id: string) {
        const repo = db.getRepository(DeliveryZone);
        const zone = await repo.findOne({ where: { id } });
        if (!zone) throw new NotFoundException('Delivery zone not found');
        zone.active = false;
        await repo.save(zone);
        return { success: true };
    }
}
