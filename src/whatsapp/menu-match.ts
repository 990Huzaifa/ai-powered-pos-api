export type CatalogCandidate = {
    kind: 'item' | 'deal';
    id: string;
    name: string;
    basePrice: string;
    aliases: string[];
    detailSnapshot?: string | null;
};

/** @deprecated use CatalogCandidate */
export type MenuCandidate = CatalogCandidate;

export type CatalogMatchLine = {
    kind: 'item' | 'deal';
    id: string;
    name: string;
    quantity: number;
    unitPrice: string;
    detailSnapshot?: string | null;
};

/** @deprecated use CatalogMatchLine */
export type MenuMatchLine = CatalogMatchLine;

const MAX_QUANTITY = 20;

export function normalizeMenuText(value: string): string {
    return value
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function matchMenuUtterance(
    utterance: string,
    items: CatalogCandidate[],
): { lines: CatalogMatchLine[]; ambiguous: string[] } {
    const normalized = normalizeMenuText(utterance);
    if (!normalized) {
        return { lines: [], ambiguous: [] };
    }

    const phraseOwners = new Map<string, Map<string, CatalogCandidate>>();
    for (const item of items) {
        const phrases = new Set<string>([
            normalizeMenuText(item.name),
            ...item.aliases.map((alias) => normalizeMenuText(alias)),
        ]);
        for (const phrase of phrases) {
            if (!phrase) {
                continue;
            }
            const owners = phraseOwners.get(phrase) ?? new Map<string, CatalogCandidate>();
            owners.set(`${item.kind}:${item.id}`, item);
            phraseOwners.set(phrase, owners);
        }
    }

    const ambiguous = [...phraseOwners.entries()]
        .filter(([, owners]) => owners.size > 1)
        .map(([phrase]) => phrase);
    const phrases = [...phraseOwners.entries()]
        .filter(([, owners]) => owners.size === 1)
        .map(([phrase, owners]) => ({
            phrase,
            item: [...owners.values()][0],
        }))
        .sort((left, right) => right.phrase.length - left.phrase.length);

    const occupied = Array<boolean>(normalized.length).fill(false);
    const quantities = new Map<string, CatalogMatchLine>();

    for (const candidate of phrases) {
        let fromIndex = 0;
        while (fromIndex < normalized.length) {
            const foundAt = normalized.indexOf(candidate.phrase, fromIndex);
            if (foundAt === -1) {
                break;
            }
            const end = foundAt + candidate.phrase.length;
            const overlaps = occupied.slice(foundAt, end).some(Boolean);
            const boundaryBefore = foundAt === 0 || normalized[foundAt - 1] === ' ';
            const boundaryAfter = end === normalized.length || normalized[end] === ' ';
            if (!overlaps && boundaryBefore && boundaryAfter) {
                for (let index = foundAt; index < end; index += 1) {
                    occupied[index] = true;
                }
                const quantity = quantityBefore(normalized, foundAt);
                const key = `${candidate.item.kind}:${candidate.item.id}`;
                const existing = quantities.get(key);
                if (existing) {
                    existing.quantity = Math.min(existing.quantity + quantity, MAX_QUANTITY);
                } else {
                    quantities.set(key, {
                        kind: candidate.item.kind,
                        id: candidate.item.id,
                        name: candidate.item.name,
                        quantity,
                        unitPrice: candidate.item.basePrice,
                        detailSnapshot: candidate.item.detailSnapshot ?? null,
                    });
                }
            }
            fromIndex = foundAt + candidate.phrase.length;
        }
    }

    return { lines: [...quantities.values()], ambiguous };
}

function quantityBefore(source: string, index: number): number {
    const prefix = source.slice(Math.max(0, index - 12), index);
    const match = prefix.match(/(\d+)\s*$/);
    if (!match) {
        return 1;
    }
    const quantity = Number(match[1]);
    if (!Number.isInteger(quantity) || quantity < 1) {
        return 1;
    }
    return Math.min(quantity, MAX_QUANTITY);
}

export function formatMinorUnits(minor: string): string {
    const negative = minor.startsWith('-');
    const digits = (negative ? minor.slice(1) : minor).replace(/\D/g, '') || '0';
    const padded = digits.padStart(3, '0');
    const whole = padded.slice(0, -2).replace(/^0+(?=\d)/, '');
    const fraction = padded.slice(-2);
    return `${negative ? '-' : ''}${whole}.${fraction}`;
}

export function lineTotalMinor(unitPrice: string, quantity: number): bigint {
    return BigInt(unitPrice) * BigInt(quantity);
}

/**
 * Same item again with an explicit number → set qty ("I want 3 zinger").
 * "add/more/another" or bare item name → add to existing qty.
 */
export function cartQuantityMode(utterance: string): 'set' | 'add' {
    const normalized = normalizeMenuText(utterance);
    if (/\b(add|another|more|extra|aur|zyada)\b/.test(normalized)) {
        return 'add';
    }
    if (/\d/.test(normalized)) {
        return 'set';
    }
    return 'add';
}

export function cartLineKey(line: {
    menuItem?: { id?: string } | null;
    deal?: { id?: string } | null;
    itemSnapshot?: Record<string, unknown> | null;
}): string | null {
    if (line.menuItem?.id) return `item:${line.menuItem.id}`;
    if (line.deal?.id) return `deal:${line.deal.id}`;
    const snap = line.itemSnapshot;
    if (!snap) return null;
    if (snap.kind === 'deal' && typeof snap.dealId === 'string') {
        return `deal:${snap.dealId}`;
    }
    if (snap.kind === 'item' && typeof snap.menuItemId === 'string') {
        return `item:${snap.menuItemId}`;
    }
    return null;
}
