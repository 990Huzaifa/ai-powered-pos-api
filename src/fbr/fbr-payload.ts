import { FbrSettings } from 'src/tenant-db/entities/fbr-settings.entity';
import { MenuItem } from 'src/tenant-db/entities/menu-item.entity';
import { Order } from 'src/tenant-db/entities/order.entity';
import { OrderItem } from 'src/tenant-db/entities/order-item.entity';
import { paisaToRupees, parseRatePercent, roundMoney } from './fbr-tax';

export type FbrInvoiceItemPayload = {
    hsCode: string;
    productDescription: string;
    rate: string;
    uoM: string;
    quantity: number;
    totalValues: number;
    valueSalesExcludingST: number;
    fixedNotifiedValueOrRetailPrice: number;
    salesTaxApplicable: number;
    salesTaxWithheldAtSource: number;
    extraTax: number;
    furtherTax: number;
    sroScheduleNo: string;
    fedPayable: number;
    discount: number;
    saleType: string;
    sroItemSerialNo: string;
};

export type FbrInvoicePayload = {
    invoiceType: 'Sale Invoice' | 'Debit Note';
    invoiceDate: string;
    sellerNTNCNIC: string;
    sellerBusinessName: string;
    sellerProvince: string;
    sellerAddress: string;
    buyerNTNCNIC: string;
    buyerBusinessName: string;
    buyerProvince: string;
    buyerAddress: string;
    buyerRegistrationType: 'Registered' | 'Unregistered';
    invoiceRefNo: string;
    scenarioId?: string;
    Reason?: string;
    reasonRemarks?: string;
    items: FbrInvoiceItemPayload[];
};

export function pkInvoiceDate(value: Date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Karachi',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(value);
}

export function fbrRateLabel(rate: string) {
    if (/exempt/i.test(rate)) return 'Exempt';
    const percent = parseRatePercent(rate);
    return `${percent}%`;
}

export function debitNoteReason(raw?: string | null) {
    const value = (raw || '').toLowerCase();
    if (value.includes('refund') || value.includes('return')) {
        return { Reason: 'Return of goods' };
    }
    if (value.includes('cancel') || value.includes('reject')) {
        return { Reason: 'Cancellation' };
    }
    return { Reason: 'Others', reasonRemarks: raw?.trim() || 'Correction' };
}

function digits(value?: string | null) {
    return (value || '').replace(/\D/g, '');
}

export function buildSalePayload(input: {
    settings: FbrSettings;
    order: Order;
    items: OrderItem[];
    menuById: Map<string, MenuItem>;
    rateLabel: string;
    sandbox: boolean;
    invoiceType?: 'Sale Invoice' | 'Debit Note';
    invoiceRefNo?: string;
    reason?: string;
}): FbrInvoicePayload {
    const settings = input.settings;
    const buyerNtn = digits(
        typeof input.order.addressSnapshot?.buyerNtnCnic === 'string'
            ? input.order.addressSnapshot.buyerNtnCnic
            : '',
    );
    const registered = buyerNtn.length === 7 || buyerNtn.length === 9 || buyerNtn.length === 13;
    const furtherRate = settings.furtherTaxBps / 100;
    const lines = input.items.map((item) => {
        const menu = item.menuItem?.id ? input.menuById.get(item.menuItem.id) : undefined;
        const saleType = menu?.saleType || settings.defaultSaleType;
        const rate = fbrRateLabel(menu?.taxRate || input.rateLabel);
        const ratePercent = parseRatePercent(rate);
        const linePaisa = BigInt(item.lineTotal);
        const exclusivePaisa = settings.pricesIncludeTax
            ? (linePaisa * 10000n) / (10000n + BigInt(Math.round(ratePercent * 100)))
            : linePaisa;
        const exclusive = paisaToRupees(exclusivePaisa);
        const salesTax = roundMoney(exclusive * (ratePercent / 100));
        const furtherTax = roundMoney(exclusive * (furtherRate / 100));
        return {
            hsCode: menu?.hsCode || settings.defaultHsCode,
            productDescription: item.nameSnapshot,
            rate,
            uoM: menu?.uom || settings.defaultUom,
            quantity: item.quantity,
            totalValues: roundMoney(exclusive + salesTax + furtherTax),
            valueSalesExcludingST: roundMoney(exclusive),
            fixedNotifiedValueOrRetailPrice: 0,
            salesTaxApplicable: salesTax,
            salesTaxWithheldAtSource: 0,
            extraTax: 0,
            furtherTax,
            sroScheduleNo: menu?.sroScheduleNo || settings.defaultSroScheduleNo || '',
            fedPayable: 0,
            discount: 0,
            saleType,
            sroItemSerialNo: menu?.sroItemSerialNo || settings.defaultSroItemSerialNo || '',
        } satisfies FbrInvoiceItemPayload;
    });

    const payload: FbrInvoicePayload = {
        invoiceType: input.invoiceType ?? 'Sale Invoice',
        invoiceDate:
            input.invoiceType === 'Debit Note'
                ? pkInvoiceDate()
                : pkInvoiceDate(input.order.createdAt ?? new Date()),
        sellerNTNCNIC: digits(settings.sellerNtnCnic),
        sellerBusinessName: settings.sellerBusinessName || '',
        sellerProvince: settings.sellerProvince || '',
        sellerAddress: settings.sellerAddress || '',
        buyerNTNCNIC: registered ? buyerNtn : '',
        buyerBusinessName: input.order.customer?.displayName || 'Walk-in',
        buyerProvince: settings.sellerProvince || '',
        buyerAddress:
            typeof input.order.addressSnapshot?.address === 'string' &&
            input.order.addressSnapshot.address
                ? input.order.addressSnapshot.address
                : settings.sellerAddress || 'N/A',
        buyerRegistrationType: registered ? 'Registered' : 'Unregistered',
        invoiceRefNo: input.invoiceRefNo || '',
        items: lines,
    };
    if (input.sandbox) payload.scenarioId = settings.sandboxScenarioId;
    if (input.invoiceType === 'Debit Note') {
        Object.assign(payload, debitNoteReason(input.reason));
    }
    return payload;
}

export function isSettingsReady(settings: FbrSettings | null, token: string | null) {
    return Boolean(
        settings?.sellerNtnCnic &&
            settings.sellerBusinessName &&
            settings.sellerProvince &&
            settings.sellerAddress &&
            token,
    );
}
