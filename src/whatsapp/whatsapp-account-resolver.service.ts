import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
    Tenant,
    TenantStatus,
} from '../master-db/entities/tenant.entity';
import { TenantDbConfig } from '../master-db/entities/tenant-db-config.entity';
import { WhatsappAccount } from '../tenant-db/entities/whatsapp-account.entity';
import { SalonWhatsappAccount } from '../tenant-db/entities/salon-whatsapp-account.entity';
import { TenantConnectionManager } from '../tenant-db/services/tenant-connection-manager.service';
import { isSalonDb } from '../tenant/salon/salon-db';

export type ResolvedWhatsappAccount = {
    tenantId: string;
    dataSource: DataSource;
    account: WhatsappAccount;
    session: string;
};

@Injectable()
export class WhatsappAccountResolver {
    private readonly logger = new Logger(WhatsappAccountResolver.name);
    private readonly cache = new Map<string, { tenantId: string; expiresAt: number }>();

    constructor(
        @InjectRepository(TenantDbConfig)
        private readonly dbConfigRepo: Repository<TenantDbConfig>,
        private readonly connections: TenantConnectionManager,
    ) {}

    /** Resolve by WAHA session name (stored in phoneNumberId). */
    async resolve(session: string | undefined): Promise<ResolvedWhatsappAccount | null> {
        if (!session) {
            return null;
        }

        const cached = this.cache.get(session);
        if (cached && cached.expiresAt > Date.now()) {
            try {
                const dataSource = await this.connections.getConnection(cached.tenantId);
                const account = await this.findAccount(dataSource, session);
                if (account) {
                    return {
                        tenantId: cached.tenantId,
                        dataSource,
                        account,
                        session: account.phoneNumberId,
                    };
                }
            } catch (error) {
                this.logger.warn(
                    `Cached tenant ${cached.tenantId} lookup failed: ${this.safeError(error)}`,
                );
            }
            this.cache.delete(session);
        }

        const configs = await this.dbConfigRepo
            .createQueryBuilder('config')
            .innerJoinAndSelect('config.tenant', 'tenant')
            .where('tenant.status = :status', { status: TenantStatus.PROVISIONED })
            .andWhere('tenant.isActive = true')
            .getMany();

        for (const config of configs) {
            const tenantId = config.tenant?.id;
            if (!tenantId) {
                continue;
            }
            try {
                const dataSource = await this.connections.getConnection(tenantId);
                const account = await this.findAccount(dataSource, session);
                if (!account) {
                    continue;
                }
                this.cache.set(session, { tenantId, expiresAt: Date.now() + 60_000 });
                return {
                    tenantId,
                    dataSource,
                    account,
                    session: account.phoneNumberId,
                };
            } catch (error) {
                this.logger.warn(
                    `Skip tenant ${(config.tenant as Tenant | undefined)?.code ?? tenantId}: ${this.safeError(error)}`,
                );
            }
        }

        return null;
    }

    private async findAccount(dataSource: DataSource, session: string) {
        if (isSalonDb(dataSource)) {
            const account = await dataSource.getRepository(SalonWhatsappAccount).findOne({
                where: { phoneNumberId: session },
                relations: ['salon', 'branch'],
            });
            if (!account) return null;
            return {
                ...account,
                restaurant: account.salon,
            } as unknown as WhatsappAccount;
        }
        return dataSource.getRepository(WhatsappAccount).findOne({
            where: { phoneNumberId: session },
            relations: ['restaurant', 'branch'],
        });
    }

    private safeError(error: unknown) {
        return error instanceof Error ? error.message : String(error);
    }
}
