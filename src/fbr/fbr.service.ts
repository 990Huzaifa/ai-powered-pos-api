import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import * as QRCode from 'qrcode';
import { DataSource, In, Repository } from 'typeorm';
import { Tenant, TenantStatus } from 'src/master-db/entities/tenant.entity';
import { TenantModule } from 'src/master-db/entities/tenant-modules.entity';
import { FbrInvoice, FbrInvoiceKind, FbrInvoiceStatus } from 'src/tenant-db/entities/fbr-invoice.entity';
import {
    FbrEnvironment,
    FbrSettings,
    FbrTaxMode,
} from 'src/tenant-db/entities/fbr-settings.entity';
import { MenuItem } from 'src/tenant-db/entities/menu-item.entity';
import { Order } from 'src/tenant-db/entities/order.entity';
import { OrderItem } from 'src/tenant-db/entities/order-item.entity';
import { Restaurant } from 'src/tenant-db/entities/restaurant.entity';
import { OrderStatus, PaymentMethod, PaymentStatus } from 'src/tenant-db/enums';
import { TenantConnectionManager } from 'src/tenant-db/services/tenant-connection-manager.service';
import { FbrClient } from './fbr-client';
import { FBR_DEFAULTS, FBR_MODULE_KEY, FBR_PROVINCES } from './fbr.constants';
import { decryptSecret, encryptSecret } from './fbr-crypto';
import { buildSalePayload, fbrRateLabel, isSettingsReady, pkInvoiceDate } from './fbr-payload';
import { isCardLikeTender, quoteRestaurantTax } from './fbr-tax';
import { UpdateFbrSettingsDto } from './dto/fbr.dto';

@Injectable()
export class FbrService {
    private readonly logger = new Logger(FbrService.name);
    private readonly cache = new Map<string, { expires: number; value: unknown }>();

    constructor(
        @InjectRepository(TenantModule)
        private readonly tenantModules: Repository<TenantModule>,
        @InjectRepository(Tenant)
        private readonly tenants: Repository<Tenant>,
        private readonly client: FbrClient,
        private readonly connections: TenantConnectionManager,
    ) {}

    async isModuleEnabled(tenantId: string) {
        const row = await this.tenantModules.findOne({
            where: { tenant: { id: tenantId }, module: { key: FBR_MODULE_KEY } },
            relations: ['module'],
        });
        return Boolean(row?.enabled && row.module?.isActive);
    }

    async assertModule(tenantId: string) {
        if (!(await this.isModuleEnabled(tenantId))) {
            throw new ForbiddenException('FBR sales tax is not enabled for this tenant');
        }
    }

    async getOrCreateSettings(db: DataSource, restaurantId: string) {
        const restaurant = await db.getRepository(Restaurant).findOne({
            where: { id: restaurantId },
        });
        if (!restaurant) throw new NotFoundException('Restaurant not found');
        const repo = db.getRepository(FbrSettings);
        let settings = await repo.findOne({
            where: { restaurant: { id: restaurantId } },
            relations: ['restaurant'],
        });
        if (!settings) {
            settings = await repo.save(
                repo.create({
                    restaurant,
                    sellerBusinessName: restaurant.name,
                    sellerAddress: restaurant.address,
                    sellerProvince: 'CAPITAL TERRITORY',
                    defaultHsCode: FBR_DEFAULTS.hsCode,
                    defaultUom: FBR_DEFAULTS.uom,
                    defaultSaleType: FBR_DEFAULTS.saleType,
                    sandboxScenarioId: FBR_DEFAULTS.sandboxScenarioId,
                    cashRate: FBR_DEFAULTS.cashRate,
                    cardRate: FBR_DEFAULTS.cardRate,
                    defaultSroScheduleNo: FBR_DEFAULTS.sroScheduleNo,
                    defaultSroItemSerialNo: FBR_DEFAULTS.sroItemSerialNo,
                }),
            );
        }
        return settings;
    }

    tokenFor(settings: FbrSettings) {
        return decryptSecret(
            settings.environment === FbrEnvironment.PRODUCTION
                ? settings.productionTokenEnc
                : settings.sandboxTokenEnc,
        );
    }

    presentSettings(settings: FbrSettings) {
        return {
            id: settings.id,
            restaurantId: settings.restaurant?.id,
            live: settings.live,
            sellerNtnCnic: settings.sellerNtnCnic,
            sellerBusinessName: settings.sellerBusinessName,
            sellerProvince: settings.sellerProvince,
            sellerAddress: settings.sellerAddress,
            strn: settings.strn,
            environment: settings.environment,
            hasSandboxToken: Boolean(settings.sandboxTokenEnc),
            hasProductionToken: Boolean(settings.productionTokenEnc),
            businessActivity: settings.businessActivity,
            sector: settings.sector,
            sandboxScenarioId: settings.sandboxScenarioId,
            taxMode: settings.taxMode,
            cashRate: settings.cashRate,
            cardRate: settings.cardRate,
            furtherTaxBps: settings.furtherTaxBps,
            pricesIncludeTax: settings.pricesIncludeTax,
            defaultHsCode: settings.defaultHsCode,
            defaultUom: settings.defaultUom,
            defaultSaleType: settings.defaultSaleType,
            defaultSroScheduleNo: settings.defaultSroScheduleNo,
            defaultSroItemSerialNo: settings.defaultSroItemSerialNo,
            softwareRegNo: settings.softwareRegNo,
            ready: isSettingsReady(settings, this.tokenFor(settings)),
        };
    }

    async saveSettings(db: DataSource, dto: UpdateFbrSettingsDto) {
        const settings = await this.getOrCreateSettings(db, dto.restaurantId);
        const assign = <K extends keyof FbrSettings>(key: K, value: FbrSettings[K] | undefined) => {
            if (value !== undefined) settings[key] = value;
        };
        assign('live', dto.live);
        assign('sellerNtnCnic', dto.sellerNtnCnic?.replace(/\D/g, '') || dto.sellerNtnCnic);
        assign('sellerBusinessName', dto.sellerBusinessName);
        assign('sellerProvince', dto.sellerProvince);
        assign('sellerAddress', dto.sellerAddress);
        assign('strn', dto.strn);
        assign('environment', dto.environment);
        assign('businessActivity', dto.businessActivity);
        assign('sector', dto.sector);
        assign('sandboxScenarioId', dto.sandboxScenarioId);
        assign('taxMode', dto.taxMode);
        assign('cashRate', dto.cashRate);
        assign('cardRate', dto.cardRate);
        assign('furtherTaxBps', dto.furtherTaxBps);
        assign('pricesIncludeTax', dto.pricesIncludeTax);
        assign('defaultHsCode', dto.defaultHsCode);
        assign('defaultUom', dto.defaultUom);
        assign('defaultSaleType', dto.defaultSaleType);
        assign('defaultSroScheduleNo', dto.defaultSroScheduleNo);
        assign('defaultSroItemSerialNo', dto.defaultSroItemSerialNo);
        assign('softwareRegNo', dto.softwareRegNo);
        if (dto.sandboxToken?.trim()) {
            settings.sandboxTokenEnc = encryptSecret(dto.sandboxToken.trim());
        }
        if (dto.productionToken?.trim()) {
            settings.productionTokenEnc = encryptSecret(dto.productionToken.trim());
        }
        await db.getRepository(FbrSettings).save(settings);
        return this.presentSettings(await this.getOrCreateSettings(db, dto.restaurantId));
    }

    async quote(
        db: DataSource,
        tenantId: string,
        restaurantId: string,
        subtotal: string,
        tender?: string,
        paymentMethod?: string,
    ) {
        if (!(await this.isModuleEnabled(tenantId))) {
            return { enabled: false, tax: '0', total: subtotal, rate: '0%' };
        }
        const settings = await this.getOrCreateSettings(db, restaurantId);
        if (!settings.live || !isSettingsReady(settings, this.tokenFor(settings))) {
            return { enabled: true, ready: false, tax: '0', total: subtotal, rate: '0%' };
        }
        const quoted = quoteRestaurantTax({
            subtotal: BigInt(subtotal || '0'),
            tender,
            paymentMethod,
            cashRate: settings.cashRate,
            cardRate: settings.cardRate,
            furtherTaxBps: settings.furtherTaxBps,
            pricesIncludeTax: settings.pricesIncludeTax,
        });
        return {
            enabled: true,
            ready: true,
            tax: quoted.tax.toString(),
            total: quoted.total.toString(),
            exclusive: quoted.exclusive.toString(),
            rate: quoted.rateLabel,
        };
    }

    async applyOrderTax(
        db: DataSource,
        tenantId: string | undefined,
        order: {
            restaurantId: string;
            subtotal: bigint;
            discount?: bigint;
            deliveryFee?: bigint;
            tender?: string | null;
            paymentMethod?: string | null;
        },
    ) {
        if (!tenantId || !(await this.isModuleEnabled(tenantId))) {
            return { tax: 0n, totalAdd: 0n, exclusiveSubtotal: order.subtotal };
        }
        if (!db.hasMetadata(FbrSettings)) {
            return { tax: 0n, totalAdd: 0n, exclusiveSubtotal: order.subtotal };
        }
        const settings = await db.getRepository(FbrSettings).findOne({
            where: { restaurant: { id: order.restaurantId } },
        });
        if (!settings?.live || !isSettingsReady(settings, this.tokenFor(settings))) {
            return { tax: 0n, totalAdd: 0n, exclusiveSubtotal: order.subtotal };
        }
        const quoted = quoteRestaurantTax({
            subtotal: order.subtotal,
            discount: order.discount,
            deliveryFee: order.deliveryFee,
            tender: order.tender,
            paymentMethod: order.paymentMethod,
            cashRate: settings.taxMode === FbrTaxMode.ITEM ? settings.cashRate : settings.cashRate,
            cardRate: settings.cardRate,
            furtherTaxBps: settings.furtherTaxBps,
            pricesIncludeTax: settings.pricesIncludeTax,
        });
        return {
            tax: quoted.tax,
            totalAdd: quoted.tax,
            exclusiveSubtotal: quoted.exclusive,
            pricesIncludeTax: settings.pricesIncludeTax,
            total: quoted.total,
        };
    }

    async maybeSubmitSale(db: DataSource, tenantId: string | undefined, orderId: string) {
        if (!tenantId || !(await this.isModuleEnabled(tenantId))) return null;
        try {
            return await this.submitSale(db, orderId);
        } catch (error) {
            this.logger.warn(
                `FBR sale submit skipped for ${orderId}: ${error instanceof Error ? error.message : error}`,
            );
            return null;
        }
    }

    async maybeSubmitDebitNote(
        db: DataSource,
        tenantId: string | undefined,
        orderId: string,
        reason: string,
    ) {
        if (!tenantId || !(await this.isModuleEnabled(tenantId))) return null;
        try {
            return await this.submitDebitNote(db, orderId, reason);
        } catch (error) {
            this.logger.warn(
                `FBR debit note skipped for ${orderId}: ${error instanceof Error ? error.message : error}`,
            );
            return null;
        }
    }

    shouldPostSale(order: Order) {
        if (order.paymentStatus === PaymentStatus.PAID) return true;
        return (
            order.paymentMethod === PaymentMethod.COD &&
            order.status === OrderStatus.DELIVERED
        );
    }

    async submitSale(db: DataSource, orderId: string) {
        const order = await this.loadOrder(db, orderId);
        if (!this.shouldPostSale(order)) {
            throw new BadRequestException('Order is not ready for FBR invoicing');
        }
        const existing = await db.getRepository(FbrInvoice).findOne({
            where: { order: { id: orderId }, kind: FbrInvoiceKind.SALE },
        });
        if (existing?.status === FbrInvoiceStatus.POSTED) return this.presentInvoice(existing);

        const settings = await this.getOrCreateSettings(db, order.restaurant.id);
        const token = this.tokenFor(settings);
        if (!settings.live || !isSettingsReady(settings, token) || !token) {
            throw new BadRequestException('FBR settings are incomplete');
        }

        const invoice =
            existing ??
            db.getRepository(FbrInvoice).create({
                restaurant: order.restaurant,
                order,
                kind: FbrInvoiceKind.SALE,
            });
        return this.postInvoice(db, invoice, settings, token, order, 'Sale Invoice');
    }

    async submitDebitNote(db: DataSource, orderId: string, reason: string) {
        const sale = await db.getRepository(FbrInvoice).findOne({
            where: {
                order: { id: orderId },
                kind: FbrInvoiceKind.SALE,
                status: FbrInvoiceStatus.POSTED,
            },
        });
        if (!sale?.fbrInvoiceNumber) return null;
        const existing = await db.getRepository(FbrInvoice).findOne({
            where: { order: { id: orderId }, kind: FbrInvoiceKind.DEBIT_NOTE },
        });
        if (existing?.status === FbrInvoiceStatus.POSTED) return this.presentInvoice(existing);

        const order = await this.loadOrder(db, orderId);
        const settings = await this.getOrCreateSettings(db, order.restaurant.id);
        const token = this.tokenFor(settings);
        if (!token) throw new BadRequestException('FBR token missing');
        const invoice =
            existing ??
            db.getRepository(FbrInvoice).create({
                restaurant: order.restaurant,
                order,
                kind: FbrInvoiceKind.DEBIT_NOTE,
                invoiceRefNo: sale.fbrInvoiceNumber,
                reason,
            });
        invoice.invoiceRefNo = sale.fbrInvoiceNumber;
        invoice.reason = reason;
        return this.postInvoice(db, invoice, settings, token, order, 'Debit Note');
    }

    async retry(db: DataSource, invoiceId: string) {
        const invoice = await db.getRepository(FbrInvoice).findOne({
            where: { id: invoiceId },
            relations: ['order', 'restaurant'],
        });
        if (!invoice) throw new NotFoundException('FBR invoice not found');
        if (invoice.kind === FbrInvoiceKind.DEBIT_NOTE) {
            return this.submitDebitNote(db, invoice.order.id, invoice.reason || 'Correction');
        }
        return this.submitSale(db, invoice.order.id);
    }

    async listInvoices(db: DataSource, restaurantId?: string) {
        return db.getRepository(FbrInvoice).find({
            where: restaurantId ? { restaurant: { id: restaurantId } } : {},
            relations: ['order'],
            order: { createdAt: 'DESC' },
            take: 100,
        }).then((rows) => rows.map((row) => this.presentInvoice(row)));
    }

    async invoiceForOrder(db: DataSource, orderId: string) {
        const rows = await db.getRepository(FbrInvoice).find({
            where: { order: { id: orderId } },
            order: { createdAt: 'ASC' },
        });
        const sale = rows.find((row) => row.kind === FbrInvoiceKind.SALE) ?? null;
        const debit = rows.find((row) => row.kind === FbrInvoiceKind.DEBIT_NOTE) ?? null;
        return {
            sale: sale ? this.presentInvoice(sale) : null,
            debitNote: debit ? this.presentInvoice(debit) : null,
        };
    }

    presentInvoice(invoice: FbrInvoice) {
        return {
            id: invoice.id,
            orderId: invoice.order?.id,
            orderNumber: invoice.order?.orderNumber,
            kind: invoice.kind,
            status: invoice.status,
            fbrInvoiceNumber: invoice.fbrInvoiceNumber,
            invoiceRefNo: invoice.invoiceRefNo,
            qrDataUrl: invoice.qrDataUrl,
            error: invoice.error,
            attempts: invoice.attempts,
            postedAt: invoice.postedAt,
            createdAt: invoice.createdAt,
        };
    }

    async validateCurrent(db: DataSource, restaurantId: string, orderId: string) {
        const order = await this.loadOrder(db, orderId);
        const settings = await this.getOrCreateSettings(db, restaurantId);
        const token = this.tokenFor(settings);
        if (!token) throw new BadRequestException('FBR token missing');
        const payload = await this.buildPayload(db, settings, order, 'Sale Invoice');
        return this.client.validate(
            token,
            settings.environment !== FbrEnvironment.PRODUCTION,
            payload,
        );
    }

    async sandboxTest(db: DataSource, restaurantId: string) {
        const settings = await this.getOrCreateSettings(db, restaurantId);
        const token = decryptSecret(settings.sandboxTokenEnc);
        if (!token) throw new BadRequestException('Sandbox token missing');
        if (!isSettingsReady({ ...settings, environment: FbrEnvironment.SANDBOX }, token)) {
            throw new BadRequestException('Seller details are incomplete');
        }
        const payload = {
            invoiceType: 'Sale Invoice' as const,
            invoiceDate: pkInvoiceDate(),
            sellerNTNCNIC: (settings.sellerNtnCnic || '').replace(/\D/g, ''),
            sellerBusinessName: settings.sellerBusinessName || '',
            sellerProvince: settings.sellerProvince || '',
            sellerAddress: settings.sellerAddress || '',
            buyerNTNCNIC: '',
            buyerBusinessName: 'Walk-in',
            buyerProvince: settings.sellerProvince || '',
            buyerAddress: settings.sellerAddress || 'N/A',
            buyerRegistrationType: 'Unregistered' as const,
            invoiceRefNo: '',
            scenarioId: settings.sandboxScenarioId || 'SN019',
            items: [
                {
                    hsCode: settings.defaultHsCode,
                    productDescription: 'Sandbox restaurant service',
                    rate: fbrRateLabel(settings.cardRate),
                    uoM: settings.defaultUom,
                    quantity: 1,
                    totalValues: 105,
                    valueSalesExcludingST: 100,
                    fixedNotifiedValueOrRetailPrice: 0,
                    salesTaxApplicable: 5,
                    salesTaxWithheldAtSource: 0,
                    extraTax: 0,
                    furtherTax: 0,
                    sroScheduleNo: settings.defaultSroScheduleNo || '',
                    fedPayable: 0,
                    discount: 0,
                    saleType: settings.defaultSaleType,
                    sroItemSerialNo: settings.defaultSroItemSerialNo || '',
                },
            ],
        };
        const validated = await this.client.validate(token, true, payload);
        const posted = await this.client.post(token, true, payload);
        return { validated, posted };
    }

    async reference(
        db: DataSource,
        restaurantId: string,
        kind: 'provinces' | 'uom' | 'items' | 'doctypes' | 'transtypes' | 'sroitems',
    ) {
        const settings = await this.getOrCreateSettings(db, restaurantId);
        const token = this.tokenFor(settings) || decryptSecret(settings.sandboxTokenEnc);
        if (!token) {
            if (kind === 'provinces') return FBR_PROVINCES.map((name) => ({ stateProvinceDesc: name }));
            return [];
        }
        const cached = this.cache.get(`${kind}:${token.slice(-8)}`);
        if (cached && cached.expires > Date.now()) return cached.value;
        const value =
            kind === 'provinces'
                ? await this.client.getProvinces(token)
                : kind === 'uom'
                  ? await this.client.getUom(token)
                  : kind === 'doctypes'
                    ? await this.client.getDocTypes(token)
                    : kind === 'transtypes'
                      ? await this.client.getTransTypes(token)
                      : kind === 'sroitems'
                        ? await this.client.getSroItems(token)
                        : await this.client.getItemCodes(token);
        this.cache.set(`${kind}:${token.slice(-8)}`, {
            expires: Date.now() + 6 * 60 * 60 * 1000,
            value,
        });
        return value;
    }

    async lookupBuyer(db: DataSource, restaurantId: string, registrationNo: string) {
        const settings = await this.getOrCreateSettings(db, restaurantId);
        const token = this.tokenFor(settings);
        if (!token) throw new BadRequestException('FBR token missing');
        const regno = registrationNo.replace(/\D/g, '');
        const [registration, statl] = await Promise.all([
            this.client.lookupRegistration(token, regno),
            this.client.lookupStatl(token, regno, pkInvoiceDate()).catch(() => null),
        ]);
        return { registration, statl };
    }

    async retryPending() {
        const tenants = await this.tenants.find({
            where: { status: In([TenantStatus.PROVISIONED, TenantStatus.SUSPENDED]) },
        });
        for (const tenant of tenants) {
            if (!(await this.isModuleEnabled(tenant.id))) continue;
            try {
                const db = await this.connections.getConnection(tenant.id);
                if (!db.hasMetadata(FbrInvoice)) continue;
                const pending = await db.getRepository(FbrInvoice).find({
                    where: {
                        status: In([
                            FbrInvoiceStatus.PENDING,
                            FbrInvoiceStatus.FAILED,
                            FbrInvoiceStatus.OFFLINE,
                        ]),
                    },
                    relations: ['order'],
                    take: 20,
                });
                for (const invoice of pending) {
                    try {
                        await this.retry(db, invoice.id);
                    } catch (error) {
                        this.logger.warn(
                            `Retry failed ${invoice.id}: ${error instanceof Error ? error.message : error}`,
                        );
                    }
                }
            } catch (error) {
                this.logger.warn(
                    `FBR retry tenant ${tenant.code}: ${error instanceof Error ? error.message : error}`,
                );
            }
        }
    }

    private async postInvoice(
        db: DataSource,
        invoice: FbrInvoice,
        settings: FbrSettings,
        token: string,
        order: Order,
        invoiceType: 'Sale Invoice' | 'Debit Note',
    ) {
        const payload = await this.buildPayload(
            db,
            settings,
            order,
            invoiceType,
            invoice.invoiceRefNo || '',
            invoice.reason || undefined,
        );
        invoice.requestPayload = payload as unknown as Record<string, unknown>;
        invoice.scenarioId = payload.scenarioId ?? null;
        invoice.attempts += 1;
        invoice.status = FbrInvoiceStatus.PENDING;
        await db.getRepository(FbrInvoice).save(invoice);

        try {
            const sandbox = settings.environment !== FbrEnvironment.PRODUCTION;
            await this.client.validate(token, sandbox, payload);
            const response = await this.client.post(token, sandbox, payload);
            invoice.responsePayload = response as unknown as Record<string, unknown>;
            const valid =
                response.validationResponse?.statusCode === '00' &&
                String(response.validationResponse?.status || '').toLowerCase() === 'valid' &&
                Boolean(response.invoiceNumber);
            if (!valid) {
                invoice.status = FbrInvoiceStatus.FAILED;
                invoice.error =
                    response.validationResponse?.error ||
                    response.validationResponse?.invoiceStatuses?.find((row) => row.error)?.error ||
                    'FBR rejected the invoice';
            } else {
                invoice.status = FbrInvoiceStatus.POSTED;
                invoice.fbrInvoiceNumber = response.invoiceNumber ?? null;
                invoice.error = null;
                invoice.postedAt = new Date();
                invoice.qrDataUrl = response.invoiceNumber
                    ? await QRCode.toDataURL(response.invoiceNumber, {
                          errorCorrectionLevel: 'M',
                          margin: 1,
                          width: 96,
                      }).catch(() =>
                          QRCode.toDataURL(response.invoiceNumber as string, {
                              errorCorrectionLevel: 'M',
                              margin: 1,
                              width: 96,
                          }),
                      )
                    : null;
            }
        } catch (error) {
            invoice.status = FbrInvoiceStatus.OFFLINE;
            invoice.error = error instanceof Error ? error.message : 'FBR request failed';
        }
        await db.getRepository(FbrInvoice).save(invoice);
        return this.presentInvoice(invoice);
    }

    private async buildPayload(
        db: DataSource,
        settings: FbrSettings,
        order: Order,
        invoiceType: 'Sale Invoice' | 'Debit Note',
        invoiceRefNo = '',
        reason?: string,
    ) {
        const items = await db.getRepository(OrderItem).find({
            where: { order: { id: order.id } },
            relations: ['menuItem'],
        });
        const menuIds = items.map((item) => item.menuItem?.id).filter(Boolean) as string[];
        const menus = menuIds.length
            ? await db.getRepository(MenuItem).find({ where: { id: In(menuIds) } })
            : [];
        const rateLabel = isCardLikeTender(order.tenderType, order.paymentMethod)
            ? settings.cardRate
            : settings.cashRate;
        return buildSalePayload({
            settings,
            order,
            items,
            menuById: new Map(menus.map((row) => [row.id, row])),
            rateLabel: settings.taxMode === FbrTaxMode.ITEM ? settings.cashRate : rateLabel,
            sandbox: settings.environment !== FbrEnvironment.PRODUCTION,
            invoiceType,
            invoiceRefNo,
            reason,
        });
    }

    private async loadOrder(db: DataSource, orderId: string) {
        const order = await db.getRepository(Order).findOne({
            where: { id: orderId },
            relations: ['restaurant', 'customer', 'branch'],
        });
        if (!order) throw new NotFoundException('Order not found');
        return order;
    }
}
