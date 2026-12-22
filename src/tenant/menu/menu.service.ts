import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DataSource, ILike, In, Repository } from 'typeorm';
import { DealItem } from 'src/tenant-db/entities/deal-item.entity';
import { Deal } from 'src/tenant-db/entities/deal.entity';
import { ItemVariant } from 'src/tenant-db/entities/item-variant.entity';
import { MenuCategory } from 'src/tenant-db/entities/menu-category.entity';
import { MenuItem } from 'src/tenant-db/entities/menu-item.entity';
import { Modifier } from 'src/tenant-db/entities/modifier.entity';
import { ModifierGroup } from 'src/tenant-db/entities/modifier-group.entity';
import { Restaurant } from 'src/tenant-db/entities/restaurant.entity';
import {
    CategoryQueryDto,
    CreateCategoryDto,
    CreateDealDto,
    CreateMenuItemDto,
    CreateModifierDto,
    CreateModifierGroupDto,
    CreateVariantDto,
    DealComponentDto,
    DealQueryDto,
    MenuItemQueryDto,
    UpdateCategoryDto,
    UpdateDealDto,
    UpdateMenuItemDto,
    UpdateModifierDto,
    UpdateModifierGroupDto,
    UpdateVariantDto,
} from './dto/menu.dto';

@Injectable()
export class MenuService {
    // ---------- Categories ----------
    listCategories(db: DataSource, q: CategoryQueryDto) {
        return db.getRepository(MenuCategory).find({
            where: q.restaurantId ? { restaurant: { id: q.restaurantId } } : {},
            order: { sortOrder: 'ASC', name: 'ASC' },
        });
    }

    async createCategory(db: DataSource, dto: CreateCategoryDto) {
        const restaurant = await this.restaurant(db, dto.restaurantId);
        const repo = db.getRepository(MenuCategory);
        return repo.save(
            repo.create({
                restaurant,
                name: dto.name,
                sortOrder: dto.sortOrder ?? 0,
                active: dto.active ?? true,
            }),
        );
    }

    async updateCategory(db: DataSource, id: string, dto: UpdateCategoryDto) {
        const repo = db.getRepository(MenuCategory);
        const category = await this.found(repo.findOne({ where: { id } }), 'Category');
        Object.assign(category, dto);
        return repo.save(category);
    }

    async deleteCategory(db: DataSource, id: string) {
        const repo = db.getRepository(MenuCategory);
        const category = await this.found(repo.findOne({ where: { id } }), 'Category');
        const used = await db
            .getRepository(MenuItem)
            .exists({ where: { category: { id } } });
        if (used) {
            throw new ConflictException('Category has items; move or remove them first');
        }
        await repo.remove(category);
        return { success: true };
    }

    // ---------- Items ----------
    async listItems(db: DataSource, q: MenuItemQueryDto) {
        const where: Record<string, unknown> = {};
        if (q.restaurantId) where.restaurant = { id: q.restaurantId };
        if (q.categoryId) where.category = { id: q.categoryId };
        if (q.q?.trim()) where.name = ILike(`%${escapeLike(q.q.trim())}%`);
        const items = await db.getRepository(MenuItem).find({
            where,
            relations: ['category'],
            order: { name: 'ASC' },
        });
        if (!items.length) return items;

        const variants = await db.getRepository(ItemVariant).find({
            where: { menuItem: { id: In(items.map((item) => item.id)) } },
            relations: ['menuItem'],
            order: { sortOrder: 'ASC', name: 'ASC' },
        });
        const byItem = new Map<string, ItemVariant[]>();
        for (const variant of variants) {
            const menuItemId = variant.menuItem?.id;
            if (!menuItemId) continue;
            const list = byItem.get(menuItemId) ?? [];
            list.push(variant);
            byItem.set(menuItemId, list);
        }

        return items.map((item) => ({
            ...item,
            variants: byItem.get(item.id) ?? [],
        }));
    }

    getItem(db: DataSource, id: string) {
        return this.found(
            db.getRepository(MenuItem).findOne({
                where: { id },
                relations: ['category'],
            }),
            'Menu item',
        );
    }

    async createItem(db: DataSource, dto: CreateMenuItemDto) {
        const restaurant = await this.restaurant(db, dto.restaurantId);
        const category = await this.categoryIn(db, dto.categoryId, dto.restaurantId);
        if (dto.sku) await this.assertSkuFree(db, dto.restaurantId, dto.sku);

        const repo = db.getRepository(MenuItem);
        const saved = await repo.save(
            repo.create({
                restaurant,
                category,
                name: dto.name,
                description: dto.description ?? null,
                basePrice: dto.basePrice,
                currency: dto.currency?.toUpperCase() ?? 'PKR',
                sku: dto.sku ?? null,
                imageKey: dto.imageKey ?? null,
                hsCode: dto.hsCode ?? null,
                uom: dto.uom ?? null,
                saleType: dto.saleType ?? null,
                taxRate: dto.taxRate ?? null,
                sroScheduleNo: dto.sroScheduleNo ?? null,
                sroItemSerialNo: dto.sroItemSerialNo ?? null,
                active: dto.active ?? true,
                available: dto.available ?? true,
            }),
        );
        return this.getItem(db, saved.id);
    }

    async updateItem(db: DataSource, id: string, dto: UpdateMenuItemDto) {
        const repo = db.getRepository(MenuItem);
        const item = await this.found(
            repo.findOne({ where: { id }, relations: ['restaurant', 'category'] }),
            'Menu item',
        );
        const { categoryId, currency, ...rest } = dto;

        if (categoryId && categoryId !== item.category.id) {
            item.category = await this.categoryIn(db, categoryId, item.restaurant.id);
        }
        if (dto.sku && dto.sku !== item.sku) {
            await this.assertSkuFree(db, item.restaurant.id, dto.sku);
        }
        if (currency) item.currency = currency.toUpperCase();
        Object.assign(item, rest);
        item.version += 1;
        await repo.save(item);
        return this.getItem(db, id);
    }

    async deleteItem(db: DataSource, id: string) {
        const repo = db.getRepository(MenuItem);
        const item = await this.found(repo.findOne({ where: { id } }), 'Menu item');
        item.active = false;
        item.available = false;
        await repo.save(item);
        return { success: true };
    }

    // ---------- Variants ----------
    async listVariants(db: DataSource, itemId: string) {
        await this.getItem(db, itemId);
        return db.getRepository(ItemVariant).find({
            where: { menuItem: { id: itemId } },
            order: { sortOrder: 'ASC', name: 'ASC' },
        });
    }

    async createVariant(db: DataSource, itemId: string, dto: CreateVariantDto) {
        const menuItem = await this.getItem(db, itemId);
        const repo = db.getRepository(ItemVariant);
        const dup = await repo.exists({
            where: { menuItem: { id: itemId }, name: dto.name },
        });
        if (dup) throw new ConflictException('Variant name already exists');
        return repo.save(
            repo.create({
                menuItem,
                name: dto.name,
                price: dto.price,
                available: dto.available ?? true,
                sortOrder: dto.sortOrder ?? 0,
            }),
        );
    }

    async updateVariant(db: DataSource, id: string, dto: UpdateVariantDto) {
        const repo = db.getRepository(ItemVariant);
        const variant = await this.found(
            repo.findOne({ where: { id }, relations: ['menuItem'] }),
            'Variant',
        );
        if (dto.name && dto.name !== variant.name) {
            const dup = await repo.exists({
                where: { menuItem: { id: variant.menuItem.id }, name: dto.name },
            });
            if (dup) throw new ConflictException('Variant name already exists');
        }
        Object.assign(variant, dto);
        return repo.save(variant);
    }

    async deleteVariant(db: DataSource, id: string) {
        const repo = db.getRepository(ItemVariant);
        const variant = await this.found(repo.findOne({ where: { id } }), 'Variant');
        await repo.remove(variant);
        return { success: true };
    }

    // ---------- Modifier groups ----------
    listModifierGroups(db: DataSource, q: CategoryQueryDto) {
        return db
            .getRepository(ModifierGroup)
            .find({
                where: q.restaurantId ? { restaurant: { id: q.restaurantId } } : {},
                order: { name: 'ASC' },
            })
            .then(async (groups) => {
                if (!groups.length) return [];
                const modifiers = await db
                    .getRepository(Modifier)
                    .createQueryBuilder('m')
                    .leftJoinAndSelect('m.group', 'g')
                    .where('g.id IN (:...ids)', { ids: groups.map((g) => g.id) })
                    .orderBy('m.name', 'ASC')
                    .getMany();
                return groups.map((g) => ({
                    ...g,
                    modifiers: modifiers
                        .filter((m) => m.group.id === g.id)
                        .map(({ group: _group, ...m }) => m),
                }));
            });
    }

    async createModifierGroup(db: DataSource, dto: CreateModifierGroupDto) {
        const restaurant = await this.restaurant(db, dto.restaurantId);
        const minSelect = dto.minSelect ?? 0;
        const maxSelect = dto.maxSelect ?? Math.max(1, minSelect);
        this.assertSelect(minSelect, maxSelect);
        const repo = db.getRepository(ModifierGroup);
        return repo.save(
            repo.create({
                restaurant,
                name: dto.name,
                minSelect,
                maxSelect,
                active: dto.active ?? true,
            }),
        );
    }

    async updateModifierGroup(db: DataSource, id: string, dto: UpdateModifierGroupDto) {
        const repo = db.getRepository(ModifierGroup);
        const group = await this.found(repo.findOne({ where: { id } }), 'Modifier group');
        Object.assign(group, dto);
        this.assertSelect(group.minSelect, group.maxSelect);
        return repo.save(group);
    }

    // ---------- Modifiers ----------
    async createModifier(db: DataSource, groupId: string, dto: CreateModifierDto) {
        const repo = db.getRepository(Modifier);
        const group = await this.found(
            db.getRepository(ModifierGroup).findOne({ where: { id: groupId } }),
            'Modifier group',
        );
        return repo.save(
            repo.create({
                group,
                name: dto.name,
                extraPrice: dto.extraPrice,
                available: dto.available ?? true,
            }),
        );
    }

    async updateModifier(db: DataSource, id: string, dto: UpdateModifierDto) {
        const repo = db.getRepository(Modifier);
        const modifier = await this.found(repo.findOne({ where: { id } }), 'Modifier');
        Object.assign(modifier, dto);
        return repo.save(modifier);
    }

    // ---------- Deals ----------
    async listDeals(db: DataSource, q: DealQueryDto) {
        const deals = await db.getRepository(Deal).find({
            where: q.restaurantId ? { restaurant: { id: q.restaurantId } } : {},
            relations: ['restaurant', 'items', 'items.menuItem', 'items.variant'],
            order: { sortOrder: 'ASC', name: 'ASC' },
        });
        return deals.map((deal) => this.presentDeal(deal));
    }

    async getDeal(db: DataSource, id: string) {
        const deal = await this.found(this.loadDeal(db, id), 'Deal');
        return this.presentDeal(deal);
    }

    async createDeal(db: DataSource, dto: CreateDealDto) {
        const restaurant = await this.restaurant(db, dto.restaurantId);
        const currency = dto.currency?.toUpperCase() ?? 'PKR';
        this.assertDealWindow(dto.startsAt, dto.endsAt);
        const components = await this.resolveDealComponents(
            db,
            dto.restaurantId,
            currency,
            dto.items,
        );

        const savedId = await db.transaction(async (manager) => {
            const deals = manager.getRepository(Deal);
            const deal = await deals.save(
                deals.create({
                    restaurant,
                    name: dto.name.trim(),
                    description: dto.description?.trim() || null,
                    price: dto.price,
                    currency,
                    imageKey: dto.imageKey ?? null,
                    active: dto.active ?? true,
                    available: dto.available ?? true,
                    startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
                    endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
                    sortOrder: dto.sortOrder ?? 0,
                }),
            );
            await this.replaceDealItems(manager.getRepository(DealItem), deal, components);
            return deal.id;
        });
        return this.getDeal(db, savedId);
    }

    async updateDeal(db: DataSource, id: string, dto: UpdateDealDto) {
        const existing = await this.found(this.loadDeal(db, id), 'Deal');
        const currency = dto.currency?.toUpperCase() ?? existing.currency;
        const startsAt = dto.startsAt !== undefined ? dto.startsAt : existing.startsAt?.toISOString();
        const endsAt = dto.endsAt !== undefined ? dto.endsAt : existing.endsAt?.toISOString();
        this.assertDealWindow(startsAt, endsAt);

        const components = dto.items
            ? await this.resolveDealComponents(db, existing.restaurant.id, currency, dto.items)
            : null;

        await db.transaction(async (manager) => {
            const deals = manager.getRepository(Deal);
            const deal = await deals.findOne({
                where: { id },
                relations: ['restaurant'],
            });
            if (!deal) throw new NotFoundException('Deal not found');
            if (dto.name !== undefined) deal.name = dto.name.trim();
            if (dto.description !== undefined) deal.description = dto.description?.trim() || null;
            if (dto.price !== undefined) deal.price = dto.price;
            if (dto.currency !== undefined) deal.currency = currency;
            if (dto.imageKey !== undefined) deal.imageKey = dto.imageKey;
            if (dto.active !== undefined) deal.active = dto.active;
            if (dto.available !== undefined) deal.available = dto.available;
            if (dto.startsAt !== undefined) deal.startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
            if (dto.endsAt !== undefined) deal.endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
            if (dto.sortOrder !== undefined) deal.sortOrder = dto.sortOrder;
            await deals.save(deal);
            if (components) {
                await manager.getRepository(DealItem).delete({ deal: { id: deal.id } });
                await this.replaceDealItems(manager.getRepository(DealItem), deal, components);
            } else if (dto.currency && dto.currency.toUpperCase() !== existing.currency) {
                await this.assertStoredDealCurrency(manager.getRepository(DealItem), deal.id, currency);
            }
        });
        return this.getDeal(db, id);
    }

    async deleteDeal(db: DataSource, id: string) {
        const repo = db.getRepository(Deal);
        const deal = await this.found(repo.findOne({ where: { id } }), 'Deal');
        deal.active = false;
        deal.available = false;
        await repo.save(deal);
        return { success: true };
    }

    // ---------- helpers ----------
    private async found<T>(p: Promise<T | null>, label: string): Promise<T> {
        const row = await p;
        if (!row) throw new NotFoundException(`${label} not found`);
        return row;
    }

    private restaurant(db: DataSource, id: string) {
        return this.found(
            db.getRepository(Restaurant).findOne({ where: { id } }),
            'Restaurant',
        );
    }

    private async categoryIn(db: DataSource, id: string, restaurantId: string) {
        const category = await this.found(
            db.getRepository(MenuCategory).findOne({
                where: { id },
                relations: ['restaurant'],
            }),
            'Category',
        );
        if (category.restaurant.id !== restaurantId) {
            throw new BadRequestException('Category belongs to another restaurant');
        }
        return category;
    }

    private async assertSkuFree(db: DataSource, restaurantId: string, sku: string) {
        const dup = await db
            .getRepository(MenuItem)
            .exists({ where: { restaurant: { id: restaurantId }, sku } });
        if (dup) throw new ConflictException('SKU already in use');
    }

    private assertSelect(min: number, max: number) {
        if (max < min) {
            throw new BadRequestException('maxSelect must be >= minSelect');
        }
    }

    private loadDeal(db: DataSource, id: string) {
        return db.getRepository(Deal).findOne({
            where: { id },
            relations: ['restaurant', 'items', 'items.menuItem', 'items.variant'],
        });
    }

    private assertDealWindow(startsAt?: string | Date | null, endsAt?: string | Date | null) {
        if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
            throw new BadRequestException('Deal end must be after the start');
        }
    }

    private async resolveDealComponents(
        db: DataSource,
        restaurantId: string,
        currency: string,
        rows: DealComponentDto[],
    ) {
        const seen = new Set<string>();
        const resolved: Array<{
            menuItem: MenuItem;
            variant: ItemVariant | null;
            quantity: number;
            sortOrder: number;
        }> = [];

        for (const [index, row] of rows.entries()) {
            const key = `${row.menuItemId}:${row.variantId ?? ''}`;
            if (seen.has(key)) {
                throw new BadRequestException('Deal lists the same item twice');
            }
            seen.add(key);

            const menuItem = await db.getRepository(MenuItem).findOne({
                where: { id: row.menuItemId, restaurant: { id: restaurantId }, active: true },
            });
            if (!menuItem) {
                throw new BadRequestException('Deal item is not on this restaurant menu');
            }
            if (menuItem.currency !== currency) {
                throw new BadRequestException('Deal items must use the deal currency');
            }

            let variant: ItemVariant | null = null;
            if (row.variantId) {
                variant = await db.getRepository(ItemVariant).findOne({
                    where: { id: row.variantId, menuItem: { id: menuItem.id } },
                });
                if (!variant) {
                    throw new BadRequestException('Variant does not belong to the menu item');
                }
            }

            resolved.push({
                menuItem,
                variant,
                quantity: row.quantity,
                sortOrder: row.sortOrder ?? index,
            });
        }
        return resolved;
    }

    private async replaceDealItems(
        repo: Repository<DealItem>,
        deal: Deal,
        components: Array<{
            menuItem: MenuItem;
            variant: ItemVariant | null;
            quantity: number;
            sortOrder: number;
        }>,
    ) {
        await repo.save(
            components.map((row) =>
                repo.create({
                    deal,
                    menuItem: row.menuItem,
                    variant: row.variant,
                    quantity: row.quantity,
                    sortOrder: row.sortOrder,
                }),
            ),
        );
    }

    private async assertStoredDealCurrency(
        repo: Repository<DealItem>,
        dealId: string,
        currency: string,
    ) {
        const rows = await repo.find({
            where: { deal: { id: dealId } },
            relations: ['menuItem'],
        });
        if (rows.some((row) => row.menuItem.currency !== currency)) {
            throw new BadRequestException('Deal items must use the deal currency');
        }
    }

    private presentDeal(deal: Deal) {
        const items = [...(deal.items ?? [])].sort(
            (a, b) => a.sortOrder - b.sortOrder || a.createdAt.getTime() - b.createdAt.getTime(),
        );
        const listPrice = items.reduce((sum, row) => {
            const unit = BigInt(row.variant?.price ?? row.menuItem.basePrice);
            return sum + unit * BigInt(row.quantity);
        }, 0n);
        const price = BigInt(deal.price);
        return {
            id: deal.id,
            restaurantId: deal.restaurant.id,
            name: deal.name,
            description: deal.description,
            price: deal.price,
            listPrice: listPrice.toString(),
            savings: (listPrice - price).toString(),
            currency: deal.currency,
            imageKey: deal.imageKey,
            active: deal.active,
            available: deal.available,
            startsAt: deal.startsAt,
            endsAt: deal.endsAt,
            sortOrder: deal.sortOrder,
            createdAt: deal.createdAt,
            updatedAt: deal.updatedAt,
            items: items.map((row) => ({
                id: row.id,
                menuItemId: row.menuItem.id,
                name: row.menuItem.name,
                variantId: row.variant?.id ?? null,
                variantName: row.variant?.name ?? null,
                quantity: row.quantity,
                unitPrice: row.variant?.price ?? row.menuItem.basePrice,
                sortOrder: row.sortOrder,
            })),
        };
    }
}

export function escapeLike(value: string) {
    return value.replace(/[\\%_]/g, '\\$&');
}
