export type FbrTender = 'CASH' | 'CARD' | 'WALLET' | 'QR' | 'ONLINE';

export function parseRatePercent(rate: string | null | undefined): number {
    if (!rate) return 0;
    const trimmed = rate.trim();
    if (!trimmed || /^exempt$/i.test(trimmed) || trimmed === '0%' || trimmed === '0') {
        return 0;
    }
    const match = trimmed.match(/(\d+(?:\.\d+)?)\s*%/);
    if (match) return Number(match[1]);
    const numeric = Number(trimmed);
    return Number.isFinite(numeric) ? numeric : 0;
}

export function isCardLikeTender(tender?: string | null, paymentMethod?: string | null) {
    const value = (tender || paymentMethod || '').toUpperCase();
    return ['CARD', 'WALLET', 'QR', 'ONLINE'].includes(value);
}

export function taxOnExclusive(amount: bigint, ratePercent: number): bigint {
    if (amount <= 0n || ratePercent <= 0) return 0n;
    const bps = BigInt(Math.round(ratePercent * 100));
    return (amount * bps + 5000n) / 10000n;
}

export function exclusiveFromInclusive(amount: bigint, ratePercent: number): bigint {
    if (amount <= 0n || ratePercent <= 0) return amount;
    const bps = BigInt(Math.round(ratePercent * 100));
    return (amount * 10000n + (10000n + bps) / 2n) / (10000n + bps);
}

export function paisaToRupees(amount: bigint | string | number): number {
    return Number(amount) / 100;
}

export function roundMoney(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function quoteRestaurantTax(input: {
    subtotal: bigint;
    discount?: bigint;
    deliveryFee?: bigint;
    tender?: string | null;
    paymentMethod?: string | null;
    cashRate: string;
    cardRate: string;
    furtherTaxBps: number;
    pricesIncludeTax: boolean;
}) {
    const discount = input.discount ?? 0n;
    const deliveryFee = input.deliveryFee ?? 0n;
    const gross = input.subtotal > discount ? input.subtotal - discount : 0n;
    const rate = parseRatePercent(
        isCardLikeTender(input.tender, input.paymentMethod) ? input.cardRate : input.cashRate,
    );
    const exclusive = input.pricesIncludeTax ? exclusiveFromInclusive(gross, rate) : gross;
    const tax = input.pricesIncludeTax ? gross - exclusive : taxOnExclusive(exclusive, rate);
    const further = taxOnExclusive(exclusive, input.furtherTaxBps / 100);
    const totalTax = tax + further;
    const total = (input.pricesIncludeTax ? gross : exclusive + totalTax) + deliveryFee;
    return {
        rate,
        rateLabel: isCardLikeTender(input.tender, input.paymentMethod)
            ? input.cardRate
            : input.cashRate,
        exclusive,
        tax: totalTax,
        salesTax: tax,
        furtherTax: further,
        deliveryFee,
        total,
    };
}
