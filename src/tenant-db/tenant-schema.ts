import { IndustryType } from '../master-db/entities/tenant.entity';
import { clinicMigrations } from './migrations/clinic';
import { commonMigrations } from './migrations/common';
import { restaurantMigrations } from './migrations/restaurant';
import { salonMigrations } from './migrations/salon';
import {
    clinicEntities,
    commonEntities,
    restaurantEntities,
    salonEntities,
} from './entities';

type MigrationClass = (typeof commonMigrations)[number] | (typeof restaurantMigrations)[number] | (typeof salonMigrations)[number];

const INDUSTRY_MIGRATIONS: Record<IndustryType, MigrationClass[]> = {
    [IndustryType.RESTAURANT]: restaurantMigrations,
    [IndustryType.SALOON]: salonMigrations,
    [IndustryType.CLINIC]: clinicMigrations,
};

const INDUSTRY_ENTITIES: Record<IndustryType, unknown[]> = {
    [IndustryType.RESTAURANT]: restaurantEntities,
    [IndustryType.SALOON]: salonEntities,
    [IndustryType.CLINIC]: clinicEntities,
};

export function resolveTenantSchemaIndustry(
    industry?: IndustryType | string | null,
): IndustryType {
    if (industry === IndustryType.SALOON && salonMigrations.length) {
        return IndustryType.SALOON;
    }
    if (industry === IndustryType.CLINIC && clinicMigrations.length) {
        return IndustryType.CLINIC;
    }
    return IndustryType.RESTAURANT;
}

export function getTenantMigrations(
    industry?: IndustryType | string | null,
): MigrationClass[] {
    const schemaIndustry = resolveTenantSchemaIndustry(industry);
    return [...commonMigrations, ...INDUSTRY_MIGRATIONS[schemaIndustry]];
}

export function getTenantEntities(industry?: IndustryType | string | null) {
    const schemaIndustry = resolveTenantSchemaIndustry(industry);
    return [...commonEntities, ...INDUSTRY_ENTITIES[schemaIndustry]] as Function[];
}
