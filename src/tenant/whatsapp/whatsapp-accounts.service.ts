import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { DataSource, FindOptionsWhere, In } from 'typeorm';
import { Branch } from 'src/tenant-db/entities/branch.entity';
import { SalonBranch } from 'src/tenant-db/entities/salon-branch.entity';
import { SalonWhatsappAccount } from 'src/tenant-db/entities/salon-whatsapp-account.entity';
import { WhatsappAccount } from 'src/tenant-db/entities/whatsapp-account.entity';
import { WhatsappAccountStatus } from 'src/tenant-db/enums';
import { isSalonDb } from '../salon/salon-db';
import {
    createSession,
    getQr,
    getSession,
    isWahaConfigured,
    publicWebhookUrl,
    restartSession,
    startSession,
    stopSession,
    updateSessionWebhooks,
    WahaError,
} from 'src/whatsapp/waha.client';
import {
    assertBranchAllowed,
    BranchAccess,
} from '../branches/branch-access';
import {
    ConnectWhatsappDto,
    UpdateWhatsappDto,
} from './dto/whatsapp-account.dto';

const TOKEN_KEY_VERSION = 'waha';
const PROVIDER = 'waha';

@Injectable()
export class WhatsappAccountsService {
    list(
        db: DataSource,
        access: BranchAccess,
        filters: { restaurantId?: string; branchId?: string },
    ) {
        if (filters.branchId) assertBranchAllowed(access, filters.branchId);

        if (isSalonDb(db)) {
            const where: FindOptionsWhere<SalonWhatsappAccount> = {};
            if (filters.restaurantId) where.salon = { id: filters.restaurantId };
            if (filters.branchId) where.branch = { id: filters.branchId };
            else if (access.branchIds) where.branch = { id: In(access.branchIds) };
            return db
                .getRepository(SalonWhatsappAccount)
                .find({
                    where,
                    relations: ['salon', 'branch'],
                    order: { createdAt: 'DESC' },
                })
                .then((rows) => rows.map((row) => this.toPublic(row)));
        }

        const where: FindOptionsWhere<WhatsappAccount> = {};
        if (filters.restaurantId) where.restaurant = { id: filters.restaurantId };
        if (filters.branchId) {
            where.branch = { id: filters.branchId };
        } else if (access.branchIds) {
            where.branch = { id: In(access.branchIds) };
        }

        return db
            .getRepository(WhatsappAccount)
            .find({
                where,
                relations: ['restaurant', 'branch'],
                order: { createdAt: 'DESC' },
            })
            .then((rows) => rows.map((row) => this.toPublic(row)));
    }

    get(db: DataSource, access: BranchAccess, id: string) {
        return this.findPublic(db, access, id);
    }

    async connect(db: DataSource, access: BranchAccess, dto: ConnectWhatsappDto) {
        this.requireWaha();
        assertBranchAllowed(access, dto.branchId);
        const branch = await this.loadBranch(db, dto.branchId);
        const session =
            dto.session?.trim() ||
            `branch_${branch.id.replace(/-/g, '').slice(0, 24)}`;
        const displayPhone = dto.displayPhone.trim();
        if (!displayPhone) {
            throw new BadRequestException('displayPhone is required');
        }

        const webhookUrl = this.webhookUrl();
        let wahaSession = await getSession(session);
        try {
            if (!wahaSession) {
                wahaSession = await createSession({ name: session, webhookUrl });
            } else {
                await updateSessionWebhooks(session, webhookUrl);
                if (
                    wahaSession.status === 'STOPPED' ||
                    wahaSession.status === 'FAILED'
                ) {
                    wahaSession = await startSession(session);
                }
            }
        } catch (err) {
            throw this.asHttp(err);
        }

        return this.upsertAccount(db, branch, {
            session,
            displayPhone,
            wahaStatus: wahaSession.status,
        });
    }

    async update(
        db: DataSource,
        access: BranchAccess,
        id: string,
        dto: UpdateWhatsappDto,
    ) {
        const account = await this.findEntity(db, access, id);
        const displayPhone = dto.displayPhone.trim();
        if (!displayPhone) {
            throw new BadRequestException('displayPhone is required');
        }

        const nextSession = dto.session?.trim();
        if (nextSession && nextSession !== account.phoneNumberId) {
            const taken = isSalonDb(db)
                ? await db.getRepository(SalonWhatsappAccount).findOne({
                      where: { phoneNumberId: nextSession },
                      relations: ['branch'],
                  })
                : await db.getRepository(WhatsappAccount).findOne({
                      where: { phoneNumberId: nextSession },
                      relations: ['branch'],
                  });
            if (taken && taken.id !== account.id) {
                throw new ConflictException(
                    'This WAHA session is already linked to another branch',
                );
            }
            if (isWahaConfigured()) {
                try {
                    const webhookUrl = this.webhookUrl();
                    let wahaSession = await getSession(nextSession);
                    if (!wahaSession) {
                        wahaSession = await createSession({
                            name: nextSession,
                            webhookUrl,
                        });
                    } else {
                        await updateSessionWebhooks(nextSession, webhookUrl);
                    }
                    account.status =
                        wahaSession.status === 'WORKING'
                            ? WhatsappAccountStatus.ACTIVE
                            : WhatsappAccountStatus.PENDING;
                } catch (err) {
                    throw this.asHttp(err);
                }
            }
            account.phoneNumberId = nextSession;
        }

        account.displayPhone = displayPhone;
        account.lastHealthAt = new Date();
        await this.saveAccount(db, account);
        return this.toPublic(account);
    }

    async reconnect(db: DataSource, access: BranchAccess, id: string) {
        this.requireWaha();
        const account = await this.findEntity(db, access, id);
        const session = account.phoneNumberId;
        try {
            await this.ensureWahaSession(session);
            await restartSession(session);
        } catch (err) {
            throw this.asHttp(err);
        }
        account.status = WhatsappAccountStatus.PENDING;
        account.lastHealthAt = new Date();
        await this.saveAccount(db, account);
        return this.toPublic(account);
    }

    async disconnect(db: DataSource, access: BranchAccess, id: string) {
        const account = await this.findEntity(db, access, id);
        try {
            if (isWahaConfigured()) {
                await stopSession(account.phoneNumberId);
            }
        } catch {
            // Session may already be gone — still mark disconnected locally
        }
        account.status = WhatsappAccountStatus.DISCONNECTED;
        account.lastHealthAt = new Date();
        await this.saveAccount(db, account);
        return this.toPublic(account);
    }

    async qr(db: DataSource, access: BranchAccess, id: string) {
        this.requireWaha();
        const account = await this.findEntity(db, access, id);
        const session = account.phoneNumberId;
        let wahaSession;
        try {
            // Do not PUT/update session here — that restarts WAHA and rotates the QR.
            wahaSession = await getSession(session);
            if (!wahaSession) {
                wahaSession = await this.ensureWahaSession(session);
            }
        } catch (err) {
            throw this.asHttp(err);
        }
        const status = wahaSession?.status || 'UNKNOWN';

        if (status === 'WORKING') {
            account.status = WhatsappAccountStatus.ACTIVE;
            account.lastHealthAt = new Date();
            await this.saveAccount(db, account);
            return {
                session,
                status,
                qr: null as string | null,
                account: this.toPublic(account),
            };
        }

        if (status === 'STOPPED' || status === 'FAILED') {
            try {
                await startSession(session);
            } catch (err) {
                throw this.asHttp(err);
            }
        }

        try {
            const qr = await getQr(session);
            const dataUrl =
                qr?.data && qr?.mimetype
                    ? `data:${qr.mimetype};base64,${qr.data}`
                    : qr?.data
                      ? `data:image/png;base64,${qr.data}`
                      : null;
            account.status = WhatsappAccountStatus.PENDING;
            account.lastHealthAt = new Date();
            await this.saveAccount(db, account);
            return {
                session,
                status: status === 'SCAN_QR_CODE' ? status : 'SCAN_QR_CODE',
                qr: dataUrl,
                account: this.toPublic(account),
            };
        } catch (err) {
            throw this.asHttp(err);
        }
    }

    async sessionStatus(db: DataSource, access: BranchAccess, id: string) {
        this.requireWaha();
        const account = await this.findEntity(db, access, id);
        let wahaSession;
        try {
            wahaSession = await getSession(account.phoneNumberId);
        } catch (err) {
            throw this.asHttp(err);
        }
        const status = wahaSession?.status || 'UNKNOWN';
        if (status === 'WORKING') {
            account.status = WhatsappAccountStatus.ACTIVE;
        } else if (status === 'FAILED' || status === 'STOPPED') {
            account.status = WhatsappAccountStatus.DISCONNECTED;
        } else {
            account.status = WhatsappAccountStatus.PENDING;
        }
        account.lastHealthAt = new Date();
        await this.saveAccount(db, account);
        return {
            session: account.phoneNumberId,
            status,
            me: wahaSession?.me ?? null,
            account: this.toPublic(account),
        };
    }

    config() {
        const configured = isWahaConfigured();
        let webhookOk = false;
        try {
            publicWebhookUrl();
            webhookOk = true;
        } catch {
            webhookOk = false;
        }
        return {
            provider: 'waha',
            enabled: configured && webhookOk,
            baseUrl: process.env.WAHA_BASE_URL?.trim() || null,
            webhookPath: '/webhooks/whatsapp',
            missing: [
                !process.env.WAHA_BASE_URL?.trim() ? 'WAHA_BASE_URL' : null,
                !process.env.WAHA_API_KEY?.trim() ? 'WAHA_API_KEY' : null,
                !webhookOk ? 'WAHA_WEBHOOK_URL or PUBLIC_API_URL' : null,
            ].filter(Boolean),
        };
    }

    private async upsertAccount(
        db: DataSource,
        branch: Branch | SalonBranch,
        input: {
            session: string;
            displayPhone: string;
            wahaStatus?: string;
        },
    ) {
        if (isSalonDb(db)) {
            return this.upsertSalonAccount(db, branch as SalonBranch, input);
        }
        const restaurantBranch = branch as Branch;
        const repo = db.getRepository(WhatsappAccount);
        const taken = await repo.findOne({
            where: { phoneNumberId: input.session },
            relations: ['branch'],
        });
        if (taken && taken.branch?.id !== restaurantBranch.id) {
            throw new ConflictException(
                'This WAHA session is already linked to another branch',
            );
        }

        let account = await repo.findOne({
            where: { branch: { id: restaurantBranch.id } },
            relations: ['restaurant', 'branch'],
        });
        if (!account) {
            account = repo.create({
                branch: restaurantBranch,
                restaurant: restaurantBranch.restaurant,
            });
        }

        account.phoneNumberId = input.session;
        account.wabaId = PROVIDER;
        account.displayPhone = input.displayPhone;
        account.accessTokenCiphertext = 'waha';
        account.keyVersion = TOKEN_KEY_VERSION;
        account.tokenExpiresAt = null;
        account.lastHealthAt = new Date();
        account.status =
            input.wahaStatus === 'WORKING'
                ? WhatsappAccountStatus.ACTIVE
                : WhatsappAccountStatus.PENDING;

        try {
            await repo.save(account);
        } catch (err) {
            const msg = err instanceof Error ? err.message : '';
            if (msg.includes('UQ_whatsapp_accounts_phoneNumberId')) {
                throw new ConflictException('Session already connected');
            }
            if (msg.includes('UQ_whatsapp_accounts_branchId')) {
                throw new ConflictException('Branch already has a WhatsApp number');
            }
            throw err;
        }

        return this.toPublic(
            await repo.findOneOrFail({
                where: { id: account.id },
                relations: ['restaurant', 'branch'],
            }),
        );
    }

    /** Create WAHA session if missing (e.g. old Meta phoneNumberId rows). */
    private async ensureWahaSession(session: string) {
        const webhookUrl = this.webhookUrl();
        let wahaSession = await getSession(session);
        if (!wahaSession) {
            wahaSession = await createSession({ name: session, webhookUrl });
            return wahaSession;
        }
        await updateSessionWebhooks(session, webhookUrl);
        return wahaSession;
    }

    private requireWaha() {
        if (!isWahaConfigured()) {
            throw new BadRequestException(
                'WAHA is not configured (WAHA_BASE_URL / WAHA_API_KEY)',
            );
        }
    }

    private webhookUrl() {
        try {
            return publicWebhookUrl();
        } catch (err) {
            throw this.asHttp(err);
        }
    }

    private async upsertSalonAccount(
        db: DataSource,
        branch: SalonBranch,
        input: { session: string; displayPhone: string; wahaStatus?: string },
    ) {
        const repo = db.getRepository(SalonWhatsappAccount);
        const taken = await repo.findOne({
            where: { phoneNumberId: input.session },
            relations: ['branch'],
        });
        if (taken && taken.branch?.id !== branch.id) {
            throw new ConflictException(
                'This WAHA session is already linked to another branch',
            );
        }

        let account = await repo.findOne({
            where: { branch: { id: branch.id } },
            relations: ['salon', 'branch'],
        });
        if (!account) {
            account = repo.create({
                branch,
                salon: branch.salon,
            });
        }

        account.phoneNumberId = input.session;
        account.wabaId = PROVIDER;
        account.displayPhone = input.displayPhone;
        account.accessTokenCiphertext = 'waha';
        account.keyVersion = TOKEN_KEY_VERSION;
        account.tokenExpiresAt = null;
        account.lastHealthAt = new Date();
        account.status =
            input.wahaStatus === 'WORKING'
                ? WhatsappAccountStatus.ACTIVE
                : WhatsappAccountStatus.PENDING;

        try {
            await repo.save(account);
        } catch (err) {
            const msg = err instanceof Error ? err.message : '';
            if (msg.includes('UQ_whatsapp_accounts_phoneNumberId')) {
                throw new ConflictException('Session already connected');
            }
            if (msg.includes('UQ_whatsapp_accounts_branchId')) {
                throw new ConflictException('Branch already has a WhatsApp number');
            }
            throw err;
        }

        return this.toPublic(
            await repo.findOneOrFail({
                where: { id: account.id },
                relations: ['salon', 'branch'],
            }),
        );
    }

    private async loadBranch(db: DataSource, branchId: string) {
        if (isSalonDb(db)) {
            const branch = await db.getRepository(SalonBranch).findOne({
                where: { id: branchId },
                relations: ['salon'],
            });
            if (!branch) throw new NotFoundException('Branch not found');
            return branch;
        }
        const branch = await db.getRepository(Branch).findOne({
            where: { id: branchId },
            relations: ['restaurant'],
        });
        if (!branch) throw new NotFoundException('Branch not found');
        return branch;
    }

    private async findEntity(db: DataSource, access: BranchAccess, id: string) {
        const account = isSalonDb(db)
            ? await db.getRepository(SalonWhatsappAccount).findOne({
                  where: { id },
                  relations: ['salon', 'branch'],
              })
            : await db.getRepository(WhatsappAccount).findOne({
                  where: { id },
                  relations: ['restaurant', 'branch'],
              });
        if (!account) throw new NotFoundException('WhatsApp account not found');
        assertBranchAllowed(access, account.branch?.id);
        return account;
    }

    private async saveAccount(db: DataSource, account: WhatsappAccount | SalonWhatsappAccount) {
        if (isSalonDb(db)) {
            return db.getRepository(SalonWhatsappAccount).save(account as SalonWhatsappAccount);
        }
        return db.getRepository(WhatsappAccount).save(account as WhatsappAccount);
    }

    private async findPublic(db: DataSource, access: BranchAccess, id: string) {
        return this.toPublic(await this.findEntity(db, access, id));
    }

    private toPublic(account: WhatsappAccount | SalonWhatsappAccount) {
        const salonAccount = account as SalonWhatsappAccount;
        const restaurantAccount = account as WhatsappAccount;
        return {
            id: account.id,
            status: account.status,
            provider: PROVIDER,
            session: account.phoneNumberId,
            wabaId: account.wabaId,
            phoneNumberId: account.phoneNumberId,
            displayPhone: account.displayPhone,
            lastHealthAt: account.lastHealthAt,
            createdAt: account.createdAt,
            updatedAt: account.updatedAt,
            branchId: account.branch?.id,
            branchName: account.branch?.name,
            restaurantId: restaurantAccount.restaurant?.id ?? salonAccount.salon?.id,
            restaurantName: restaurantAccount.restaurant?.name ?? salonAccount.salon?.name,
        };
    }

    private asHttp(err: unknown): never {
        if (err instanceof WahaError) {
            throw new BadRequestException(err.message || 'WAHA request failed');
        }
        throw err;
    }
}
