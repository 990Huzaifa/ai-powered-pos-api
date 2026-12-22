import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Subscription } from 'src/master-db/entities/subscription.entity';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { Restaurant } from 'src/tenant-db/entities/restaurant.entity';
import { SalonBranch } from 'src/tenant-db/entities/salon-branch.entity';
import { Salon } from 'src/tenant-db/entities/salon.entity';
import { User } from 'src/tenant-db/entities/user.entity';
import { WhatsappAccount } from 'src/tenant-db/entities/whatsapp-account.entity';
import { SalonWhatsappAccount } from 'src/tenant-db/entities/salon-whatsapp-account.entity';
import { isSalonDb } from '../salon/salon-db';

const LABELS: Record<string, string> = {
    USER: 'Users',
    STORAGE: 'Storage',
    BUSINESS: 'Business',
    EMPLOYEES: 'Employees',
    SQL_AGENT_DAILY: 'SQL agent daily',
    SQL_AGENT_MONTHLY: 'SQL agent monthly',
    WHATSAPP: 'WhatsApp',
    DAILY_BACKUP: 'Daily backup',
    BRANCHES: 'Branches',
    BRAND: 'Brands',
};

@Injectable()
export class TenantLimitsService {
    constructor(
        @InjectRepository(Subscription)
        private readonly subscriptionRepo: Repository<Subscription>,
    ) {}

    async get(db: DataSource, tenantId: string) {
        const subscription = await this.subscriptionRepo.findOne({
            where: { tenant: { id: tenantId } },
            relations: [
                'plan',
                'plan.plan_limits',
                'subscriptionAddons',
                'subscriptionAddons.addon',
            ],
        });

        const salon = isSalonDb(db);
        const [brands, branches, users, whatsapp] = await Promise.all([
            salon ? db.getRepository(Salon).count() : db.getRepository(Restaurant).count(),
            salon ? db.getRepository(SalonBranch).count() : db.getRepository(Branch).count(),
            db.getRepository(User).count(),
            salon
                ? db.getRepository(SalonWhatsappAccount).count()
                : db.getRepository(WhatsappAccount).count(),
        ]);

        const usedByKey: Record<string, number | null> = {
            USER: users,
            EMPLOYEES: users,
            BUSINESS: brands,
            BRAND: brands,
            BRANCHES: branches,
            WHATSAPP: whatsapp,
            STORAGE: null,
            SQL_AGENT_DAILY: null,
            SQL_AGENT_MONTHLY: null,
            DAILY_BACKUP: null,
        };

        const allowed = new Map<string, number>();
        for (const limit of subscription?.plan?.plan_limits ?? []) {
            allowed.set(
                limit.limitKey,
                (allowed.get(limit.limitKey) ?? 0) + Number(limit.limitValue || 0),
            );
        }
        for (const row of subscription?.subscriptionAddons ?? []) {
            const key = row.addon?.limitKey;
            if (!key) continue;
            allowed.set(
                key,
                (allowed.get(key) ?? 0) +
                    Number(row.addon.limitValue || 0) * Number(row.quantity || 0),
            );
        }

        const limits = [...allowed.entries()].map(([key, value]) => {
            const used = usedByKey[key] ?? null;
            return {
                key,
                label: LABELS[key] ?? key,
                allowed: value,
                used,
                remaining: used === null ? null : Math.max(0, value - used),
            };
        });

        return {
            plan: subscription?.plan
                ? { id: subscription.plan.id, title: subscription.plan.title }
                : null,
            status: subscription?.status ?? null,
            expiresAt: subscription?.expiresAt ?? null,
            limits,
        };
    }
}
