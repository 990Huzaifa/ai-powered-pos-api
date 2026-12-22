import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant } from 'src/master-db/entities/tenant.entity';
import { TenantGeoPolicy } from 'src/master-db/entities/tenant-geo-policy.entity';
import { TenantModule } from 'src/master-db/entities/tenant-modules.entity';
import { TenantProfile } from 'src/master-db/entities/tenant-profile.entity';
import { TenantSettings } from 'src/master-db/entities/tenant-settings.entity';
import { TenantTheme } from 'src/master-db/entities/tenant-themes.entity';
import { Subscription } from 'src/master-db/entities/subscription.entity';

@Injectable()
export class TenantMasterService {
    constructor(
        @InjectRepository(Tenant)
        private readonly tenantRepo: Repository<Tenant>,
        @InjectRepository(TenantProfile)
        private readonly profileRepo: Repository<TenantProfile>,
        @InjectRepository(TenantSettings)
        private readonly settingsRepo: Repository<TenantSettings>,
        @InjectRepository(TenantTheme)
        private readonly themeRepo: Repository<TenantTheme>,
        @InjectRepository(TenantGeoPolicy)
        private readonly geoRepo: Repository<TenantGeoPolicy>,
        @InjectRepository(TenantModule)
        private readonly moduleRepo: Repository<TenantModule>,
        @InjectRepository(Subscription)
        private readonly subscriptionRepo: Repository<Subscription>,
    ) {}

    async get(tenantId: string) {
        const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
        if (!tenant) throw new NotFoundException('Tenant not found');

        const [profile, settings, theme, geoPolicy, modules, subscription] = await Promise.all([
            this.profileRepo.findOne({ where: { tenant: { id: tenantId } } }),
            this.settingsRepo.findOne({ where: { tenant: { id: tenantId } } }),
            this.themeRepo.findOne({ where: { tenant: { id: tenantId } } }),
            this.geoRepo.findOne({ where: { tenant: { id: tenantId } } }),
            this.moduleRepo.find({
                where: { tenant: { id: tenantId } },
                relations: ['module'],
            }),
            this.subscriptionRepo.findOne({
                where: { tenant: { id: tenantId } },
                relations: ['plan'],
            }),
        ]);

        return {
            tenant: {
                id: tenant.id,
                code: tenant.code,
                name: tenant.name,
                email: tenant.email,
                industryType: tenant.industryType,
                isActive: tenant.isActive,
                status: tenant.status,
                createdAt: tenant.createdAt,
                updatedAt: tenant.updatedAt,
            },
            profile: profile
                ? {
                      displayName: profile.displayName,
                      logoUrl: profile.logoUrl ?? null,
                      phone: profile.phone ?? null,
                      address: profile.address ?? null,
                      supportEmail: profile.supportEmail ?? null,
                  }
                : null,
            settings: settings
                ? {
                      timezone: settings.timezone,
                      currency: settings.currency,
                      baseUom: settings.baseUom,
                      baseLocale: settings.baseLocale,
                  }
                : null,
            theme: theme
                ? {
                      primaryColor: theme.primaryColor,
                      secondaryColor: theme.secondaryColor,
                      accentColor: theme.accentColor,
                      darkMode: theme.darkMode,
                  }
                : null,
            geoPolicy: geoPolicy
                ? {
                      scopeType: geoPolicy.scope_type,
                      countryId: geoPolicy.country_id,
                      stateId: geoPolicy.state_id,
                      isActive: geoPolicy.is_active,
                  }
                : null,
            modules: modules.map((row) => ({
                id: row.module?.id ?? row.id,
                key: row.module?.key ?? null,
                name: row.module?.name ?? null,
                enabled: row.enabled,
            })),
            subscription: subscription
                ? {
                      status: subscription.status,
                      expiresAt: subscription.expiresAt ?? null,
                      plan: subscription.plan
                          ? { id: subscription.plan.id, title: subscription.plan.title }
                          : null,
                  }
                : null,
        };
    }
}
